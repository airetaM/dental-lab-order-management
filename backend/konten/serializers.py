"""Serializer für Registrierung, Anmeldung und das eigene Konto.

Die API spricht deutsch (``benutzername``, ``passwort``), Django arbeitet mit
``username``. Die Übersetzung passiert an genau dieser Stelle, damit das
Frontend die Fehlermeldungen direkt am Feld anzeigen kann.
"""

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

Benutzer = get_user_model()

BENUTZERNAME_VERGEBEN = "Dieser Benutzername ist bereits vergeben."
PASSWORT_STIMMT_NICHT_UEBEREIN = "Die Passwörter stimmen nicht überein."
ANMELDUNG_FEHLGESCHLAGEN = "Benutzername oder Passwort ist falsch."


class BenutzerSerializer(serializers.ModelSerializer):
    """Minimales Konto-Objekt für die Antworten der Auth-Endpunkte."""

    benutzername = serializers.CharField(source="username", read_only=True)

    class Meta:
        model = Benutzer
        fields = ("id", "benutzername")


class RegistrierungSerializer(serializers.Serializer):
    """Eingabe für ein neues Konto. Das Passwort wird mit Djangos Validatoren geprüft."""

    benutzername = serializers.CharField(
        max_length=150,
        validators=[UnicodeUsernameValidator()],
    )
    passwort = serializers.CharField(write_only=True, trim_whitespace=False)
    passwort_wiederholung = serializers.CharField(
        write_only=True, required=False, trim_whitespace=False
    )

    def validate_benutzername(self, wert):
        # Auch Schreibweisen wie "Demo" neben "demo" wären für Nutzer verwirrend.
        if Benutzer.objects.filter(username__iexact=wert).exists():
            raise serializers.ValidationError(BENUTZERNAME_VERGEBEN)
        return wert

    def validate(self, daten):
        wiederholung = daten.get("passwort_wiederholung")
        if wiederholung is not None and wiederholung != daten["passwort"]:
            raise serializers.ValidationError(
                {"passwort_wiederholung": [PASSWORT_STIMMT_NICHT_UEBEREIN]}
            )

        try:
            validate_password(daten["passwort"], user=Benutzer(username=daten["benutzername"]))
        except DjangoValidationError as fehler:
            raise serializers.ValidationError({"passwort": list(fehler.messages)}) from fehler

        return daten

    def create(self, validated_data):
        validated_data.pop("passwort_wiederholung", None)
        passwort = validated_data.pop("passwort")
        return Benutzer.objects.create_user(
            username=validated_data["benutzername"], password=passwort
        )


class AnmeldungSerializer(serializers.Serializer):
    """Eingabe für die Anmeldung. Die Prüfung der Zugangsdaten macht die View."""

    benutzername = serializers.CharField()
    passwort = serializers.CharField(write_only=True, trim_whitespace=False)
