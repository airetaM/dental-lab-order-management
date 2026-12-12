"""Tests für Registrierung, Anmeldung, Abmeldung und das eigene Konto."""

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db

Benutzer = get_user_model()

REGISTRIEREN = "/api/auth/registrieren/"
ANMELDEN = "/api/auth/anmelden/"
ABMELDEN = "/api/auth/abmelden/"
ICH = "/api/auth/ich/"

PASSWORT = "labor-queue-2026"


@pytest.fixture
def api():
    return APIClient()


def auth_header(token):
    return {"HTTP_AUTHORIZATION": f"Token {token.key}"}


def test_api_verlangt_standardmaessig_ein_token():
    assert settings.REST_FRAMEWORK["DEFAULT_AUTHENTICATION_CLASSES"] == [
        "rest_framework.authentication.TokenAuthentication"
    ]
    assert settings.REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] == [
        "rest_framework.permissions.IsAuthenticated"
    ]


def test_registrierung_legt_konto_mit_gehashtem_passwort_an(api):
    antwort = api.post(
        REGISTRIEREN,
        {"benutzername": "neu", "passwort": PASSWORT, "passwort_wiederholung": PASSWORT},
        format="json",
    )

    assert antwort.status_code == 201
    assert antwort.data["token"]
    assert antwort.data["benutzer"] == {"id": antwort.data["benutzer"]["id"], "benutzername": "neu"}

    benutzer = Benutzer.objects.get(username="neu")
    assert benutzer.password != PASSWORT
    assert benutzer.check_password(PASSWORT)
    assert Token.objects.filter(user=benutzer).count() == 1


def test_anmeldung_liefert_token_und_konto(api):
    Benutzer.objects.create_user(username="muster", password=PASSWORT)

    antwort = api.post(
        ANMELDEN, {"benutzername": "muster", "passwort": PASSWORT}, format="json"
    )

    assert antwort.status_code == 200
    assert antwort.data["benutzer"]["benutzername"] == "muster"
    assert Token.objects.get(user__username="muster").key == antwort.data["token"]


def test_registrierung_mit_vergebenem_namen_wird_abgelehnt(api):
    Benutzer.objects.create_user(username="muster", password=PASSWORT)

    antwort = api.post(
        REGISTRIEREN, {"benutzername": "muster", "passwort": PASSWORT}, format="json"
    )

    assert antwort.status_code == 400
    assert antwort.data["benutzername"] == ["Dieser Benutzername ist bereits vergeben."]
    assert Benutzer.objects.filter(username="muster").count() == 1


def test_registrierung_mit_zu_kurzem_passwort_wird_am_feld_abgelehnt(api):
    antwort = api.post(
        REGISTRIEREN, {"benutzername": "kurz", "passwort": "kurz"}, format="json"
    )

    assert antwort.status_code == 400
    assert "passwort" in antwort.data
    assert Benutzer.objects.filter(username="kurz").exists() is False


def test_registrierung_mit_abweichender_wiederholung_wird_abgelehnt(api):
    antwort = api.post(
        REGISTRIEREN,
        {
            "benutzername": "tippfehler",
            "passwort": PASSWORT,
            "passwort_wiederholung": "anders-2026",
        },
        format="json",
    )

    assert antwort.status_code == 400
    assert antwort.data["passwort_wiederholung"] == ["Die Passwörter stimmen nicht überein."]
    assert Benutzer.objects.filter(username="tippfehler").exists() is False


def test_anmeldung_mit_falschem_passwort_wird_abgelehnt(api):
    Benutzer.objects.create_user(username="muster", password=PASSWORT)

    antwort = api.post(
        ANMELDEN, {"benutzername": "muster", "passwort": "falsch-2026"}, format="json"
    )

    assert antwort.status_code == 400
    assert antwort.data["non_field_errors"] == ["Benutzername oder Passwort ist falsch."]
    assert Token.objects.filter(user__username="muster").exists() is False


def test_zugriff_ohne_token_wird_abgelehnt(api):
    antwort = api.get(ICH)

    assert antwort.status_code == 401


def test_ich_liefert_das_eigene_konto(api):
    benutzer = Benutzer.objects.create_user(username="muster", password=PASSWORT)
    token = Token.objects.create(user=benutzer)

    antwort = api.get(ICH, **auth_header(token))

    assert antwort.status_code == 200
    assert antwort.data["benutzer"] == {"id": benutzer.id, "benutzername": "muster"}


def test_abmeldung_macht_das_token_ungueltig(api):
    benutzer = Benutzer.objects.create_user(username="muster", password=PASSWORT)
    token = Token.objects.create(user=benutzer)

    antwort = api.post(ABMELDEN, **auth_header(token))
    assert antwort.status_code == 204
    assert Token.objects.filter(user=benutzer).exists() is False

    danach = api.get(ICH, **auth_header(token))
    assert danach.status_code == 401
