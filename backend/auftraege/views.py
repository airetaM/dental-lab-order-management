"""HTTP-Endpunkte unter ``/api/``: Aufträge, Labore, Kennzahlen.

Die Views verdrahten nur: Berechtigung, Query-Parameter, Serializer, Service.
Jede fachliche Entscheidung – Validierung, Nummernvergabe, Statusübergänge,
Kennzahlen – liegt in ``services.py``.
"""

from django.shortcuts import get_object_or_404
from django.urls import reverse
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from auftraege import services
from auftraege.filters import filtere_auftraege
from auftraege.models import Auftrag, Labor
from auftraege.serializers import (
    AuftragDetailSerializer,
    AuftragListeSerializer,
    AuftragSchreibenSerializer,
    LaborSerializer,
    StatusWechselSerializer,
)


class AuftragListeAnlegenView(generics.ListCreateAPIView):
    """``GET`` die Queue (Filter, Suche, Sortierung, Paginierung), ``POST`` ein Auftrag.

    Die Detail-Ansicht hängt per ``auftragsnummer``, weil das die Nummer ist,
    die im Labor auf dem Auftrag steht. ``id`` bleibt der stabile Schlüssel im
    Datensatz selbst.
    """

    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Auftrag.objects.select_related("labor")
        return filtere_auftraege(qs, self.request.query_params)

    def get_serializer_class(self):
        if self.request.method == "POST":
            return AuftragSchreibenSerializer
        return AuftragListeSerializer

    def create(self, request, *args, **kwargs):
        eingabe = self.get_serializer(data=request.data)
        eingabe.is_valid(raise_exception=True)
        # Regeln R1–R5, Nummernvergabe und Start-Ereignis macht der Service.
        auftrag = services.lege_auftrag_an(daten=dict(eingabe.validated_data))
        kopf = {"Location": reverse("auftraege:auftrag-detail", args=[auftrag.auftragsnummer])}
        return Response(
            AuftragDetailSerializer(auftrag).data,
            status=status.HTTP_201_CREATED,
            headers=kopf,
        )


class AuftragDetailView(generics.RetrieveAPIView):
    """Ein Auftrag mit vollständigem Ereignisverlauf."""

    permission_classes = [IsAuthenticated]
    serializer_class = AuftragDetailSerializer
    lookup_field = "auftragsnummer"

    def get_queryset(self):
        return Auftrag.objects.select_related("labor").prefetch_related("ereignisse")


class AuftragStatusView(APIView):
    """``POST`` auf ``/api/auftraege/<auftragsnummer>/status/`` wechselt den Status.

    Der Body ist ``{"status": "geprueft", "kommentar": "..."}``. Erlaubte
    Übergänge und Pflichtkommentare prüft ``services.wechsle_status()``.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, auftragsnummer):
        auftrag = get_object_or_404(
            Auftrag.objects.select_related("labor"), auftragsnummer=auftragsnummer
        )
        eingabe = StatusWechselSerializer(data=request.data)
        eingabe.is_valid(raise_exception=True)

        auftrag = services.wechsle_status(
            auftrag=auftrag,
            ziel=eingabe.validated_data["status"],
            kommentar=eingabe.validated_data["kommentar"],
        )
        return Response(AuftragDetailSerializer(auftrag).data)


class LaborListeView(generics.ListAPIView):
    """Stammdaten aller Labore. ``?aktiv=true`` liefert nur die aktiven."""

    permission_classes = [IsAuthenticated]
    serializer_class = LaborSerializer
    queryset = Labor.objects.all()

    def get_queryset(self):
        qs = super().get_queryset()
        aktiv = self.request.query_params.get("aktiv")
        if not aktiv:
            return qs
        if aktiv not in ("true", "false"):
            raise ValidationError({"aktiv": ["Erlaubt sind true oder false."]})
        return qs.filter(aktiv=aktiv == "true")


class KennzahlenView(APIView):
    """Aggregate der Queue: offene Aufträge je Status, Express-Anteil,
    überfällige Aufträge und mittlere Durchlaufzeit."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(services.kennzahlen())
