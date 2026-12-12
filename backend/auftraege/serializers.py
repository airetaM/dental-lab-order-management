"""Serializer für Aufträge, Statusereignisse und Labore.

Drei Formen, ein Vertrag:

- ``AuftragListeSerializer`` – Zeile der Queue, ohne Ereignisse
- ``AuftragDetailSerializer`` – ein Auftrag mit Ereignisverlauf
- ``AuftragSchreibenSerializer`` – Eingabe beim Anlegen, ``labor`` als ID

Die Feldnamen sind die Modellnamen und damit deutsch benannt (``auftragsnummer``,
``wunschtermin``, ``status``). Labels kommen zusätzlich als ``*_anzeige`` aus dem
Backend, damit das Frontend sie nicht doppelt pflegt.

Fachliche Regeln stehen ausschließlich in ``services.py``. Der Schreib-Serializer
prüft deshalb nur die Feldform; ``services.lege_auftrag_an()`` prüft R1–R5 und
meldet Feldfehler im gleichen Format.
"""

from rest_framework import serializers

from auftraege.models import Auftrag, Labor, StatusEreignis


class LaborSerializer(serializers.ModelSerializer):
    """Stammdaten eines Labors."""

    class Meta:
        model = Labor
        fields = ("id", "name", "kundennummer", "ort", "ansprechpartner", "aktiv")


class LaborKurzSerializer(serializers.ModelSerializer):
    """Labor, wie es in einem Auftrag mitgeliefert wird. Nur was die Queue zeigt."""

    class Meta:
        model = Labor
        fields = ("id", "name", "kundennummer")
        read_only_fields = fields


class StatusEreignisSerializer(serializers.ModelSerializer):
    """Ein Eintrag im Verlauf. Ereignisse werden nur gelesen, nie geschrieben."""

    von_status_anzeige = serializers.CharField(
        source="get_von_status_display", read_only=True
    )
    nach_status_anzeige = serializers.CharField(
        source="get_nach_status_display", read_only=True
    )

    class Meta:
        model = StatusEreignis
        fields = (
            "id",
            "von_status",
            "von_status_anzeige",
            "nach_status",
            "nach_status_anzeige",
            "kommentar",
            "erstellt_am",
        )
        read_only_fields = fields


class AuftragListeSerializer(serializers.ModelSerializer):
    """Ein Auftrag als Zeile der Queue. Bewusst ohne Ereignisse."""

    labor = LaborKurzSerializer(read_only=True)
    indikation_anzeige = serializers.CharField(source="get_indikation_display", read_only=True)
    material_anzeige = serializers.CharField(source="get_material_display", read_only=True)
    verfahren_anzeige = serializers.CharField(source="get_verfahren_display", read_only=True)
    prioritaet_anzeige = serializers.CharField(source="get_prioritaet_display", read_only=True)
    status_anzeige = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Auftrag
        fields = (
            "id",
            "auftragsnummer",
            "labor",
            "indikation",
            "indikation_anzeige",
            "material",
            "material_anzeige",
            "verfahren",
            "verfahren_anzeige",
            "stl_mundsituation",
            "stl_konstruktion",
            "zahnhilfe",
            "angulation_grad",
            "prioritaet",
            "prioritaet_anzeige",
            "wunschtermin",
            "status",
            "status_anzeige",
            "kommentar",
            "erstellt_am",
            "geaendert_am",
            "abgeschlossen_am",
        )
        read_only_fields = fields


class AuftragDetailSerializer(AuftragListeSerializer):
    """Ein Auftrag mit vollständigem Ereignisverlauf."""

    ereignisse = StatusEreignisSerializer(many=True, read_only=True)

    class Meta(AuftragListeSerializer.Meta):
        fields = (*AuftragListeSerializer.Meta.fields, "ereignisse")
        read_only_fields = fields


class AuftragSchreibenSerializer(serializers.ModelSerializer):
    """Eingabe für einen neuen Auftrag.

    ``auftragsnummer`` und ``status`` fehlen absichtlich: beide setzt der Service.
    Gespeichert wird nicht über ``save()``, sondern über
    ``services.lege_auftrag_an(daten=serializer.validated_data)``.
    """

    class Meta:
        model = Auftrag
        fields = (
            "labor",
            "indikation",
            "material",
            "verfahren",
            "stl_mundsituation",
            "stl_konstruktion",
            "zahnhilfe",
            "angulation_grad",
            "prioritaet",
            "wunschtermin",
            "kommentar",
        )


class StatusWechselSerializer(serializers.Serializer):
    """Eingabe für einen Statuswechsel. Die Übergangsregeln prüft der Service.

    ``status`` ist bewusst ein freies Textfeld: so stammt auch die Meldung für
    einen unbekannten Status aus ``services.wechsle_status()``.
    """

    status = serializers.CharField()
    kommentar = serializers.CharField(required=False, allow_blank=True, default="")
