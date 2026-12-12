"""Auth-Endpunkte unter ``/api/auth/``.

Standardmäßig verlangt die API ein Token (siehe ``REST_FRAMEWORK`` in den
Einstellungen). Registrierung und Anmeldung hebeln das bewusst aus, Abmelden
und das eigene Konto setzen es ausdrücklich voraus.
"""

from django.contrib.auth import authenticate
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from konten.serializers import (
    ANMELDUNG_FEHLGESCHLAGEN,
    AnmeldungSerializer,
    BenutzerSerializer,
    RegistrierungSerializer,
)


class RegisterView(APIView):
    """Legt ein Konto an und gibt direkt ein Token zurück."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        eingabe = RegistrierungSerializer(data=request.data)
        eingabe.is_valid(raise_exception=True)
        benutzer = eingabe.save()
        token = Token.objects.create(user=benutzer)
        return Response(
            {"token": token.key, "benutzer": BenutzerSerializer(benutzer).data},
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Prüft die Zugangsdaten und liefert das Token des Kontos."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        eingabe = AnmeldungSerializer(data=request.data)
        eingabe.is_valid(raise_exception=True)
        benutzer = authenticate(
            request,
            username=eingabe.validated_data["benutzername"],
            password=eingabe.validated_data["passwort"],
        )
        if benutzer is None:
            # Bewusst ohne Feldbezug: die Antwort verrät nicht, ob der Name existiert.
            raise ValidationError({"non_field_errors": [ANMELDUNG_FEHLGESCHLAGEN]})

        token, _ = Token.objects.get_or_create(user=benutzer)
        return Response({"token": token.key, "benutzer": BenutzerSerializer(benutzer).data})


class LogoutView(APIView):
    """Löscht das Token des angemeldeten Kontos. Danach ist es ungültig."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        request.auth.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """Gibt das eigene Konto zurück."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"benutzer": BenutzerSerializer(request.user).data})
