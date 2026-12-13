"""Tests für den Seed-Command: idempotent, Statusvielfalt und Testkonto."""

from datetime import timedelta
from io import StringIO

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.utils import timezone
from rest_framework.authtoken.models import Token

from auftraege.choices import AuftragStatus
from auftraege.models import Auftrag, Labor, StatusEreignis

pytestmark = pytest.mark.django_db

Benutzer = get_user_model()

KUNDENNUMMER_PREFIX = "L-10"


def seed(*argumente):
    """Führt den Command aus und schluckt die Ausgabe."""
    call_command("seed_demo", *argumente, stdout=StringIO())


def test_seed_legt_labore_auftraege_und_testkonto_an():
    seed()

    assert Labor.objects.filter(kundennummer__startswith=KUNDENNUMMER_PREFIX).count() == 3
    assert Auftrag.objects.count() == 12

    benutzer = Benutzer.objects.get(username="demo")
    assert benutzer.check_password("demo1234")
    assert Token.objects.filter(user=benutzer).count() == 1


def test_testkonto_darf_in_den_admin_bereich():
    seed()

    benutzer = Benutzer.objects.get(username="demo")
    assert benutzer.is_active
    assert benutzer.is_staff
    assert benutzer.is_superuser


def test_zweiter_lauf_doppelt_nichts():
    seed()
    labore = Labor.objects.count()
    auftraege = Auftrag.objects.count()
    ereignisse = StatusEreignis.objects.count()

    seed()

    assert Labor.objects.count() == labore
    assert Auftrag.objects.count() == auftraege
    assert StatusEreignis.objects.count() == ereignisse
    assert Benutzer.objects.filter(username="demo").count() == 1
    assert Token.objects.filter(user__username="demo").count() == 1


def test_reset_legt_demo_daten_neu_an_ohne_zu_doppeln():
    seed()
    auftraege = Auftrag.objects.count()
    ereignisse = StatusEreignis.objects.count()

    seed("--reset")

    assert Labor.objects.count() == 3
    assert Auftrag.objects.count() == auftraege
    assert StatusEreignis.objects.count() == ereignisse
    assert Benutzer.objects.filter(username="demo").count() == 1


def test_seed_verteilt_die_auftraege_ueber_alle_status():
    seed()

    status = set(Auftrag.objects.values_list("status", flat=True))
    assert status == set(AuftragStatus.values)
    assert Auftrag.objects.filter(status=AuftragStatus.STORNIERT).exists()
    assert Auftrag.objects.filter(status=AuftragStatus.ABGESCHLOSSEN).exists()


def test_abgeschlossener_auftrag_hat_die_vollstaendige_ereigniskette():
    seed()

    auftrag = Auftrag.objects.filter(status=AuftragStatus.ABGESCHLOSSEN).first()
    assert auftrag is not None
    kette = list(auftrag.ereignisse.values_list("nach_status", flat=True))

    assert kette == [
        AuftragStatus.EINGEGANGEN,
        AuftragStatus.GEPRUEFT,
        AuftragStatus.IN_FERTIGUNG,
        AuftragStatus.NACHARBEIT,
        AuftragStatus.VERSANDT,
        AuftragStatus.ABGESCHLOSSEN,
    ]


def test_seed_erzeugt_ueberfaellige_auftraege_und_zukunftstermine():
    seed()
    heute = timezone.localdate()

    offene = Auftrag.objects.exclude(
        status__in=[AuftragStatus.ABGESCHLOSSEN, AuftragStatus.STORNIERT]
    )
    assert offene.filter(wunschtermin__lt=heute).exists()
    assert offene.filter(wunschtermin__gte=heute).exists()


def test_seed_setzt_das_passwort_eines_vorhandenen_kontos_zurueck():
    Benutzer.objects.create_user(username="demo", password="altes-passwort")

    seed()

    benutzer = Benutzer.objects.get(username="demo")
    assert benutzer.check_password("demo1234")
    assert not benutzer.check_password("altes-passwort")
    assert Benutzer.objects.filter(username="demo").count() == 1


def test_seed_erkennt_vorhandene_demo_daten_am_praefix():
    Labor.objects.create(name="Labor Nordlicht", kundennummer="L-1001")

    seed()

    # Nur das einzige vorhandene Demo-Labor bleibt, nichts wird ergänzt.
    assert Labor.objects.count() == 1
    assert Auftrag.objects.count() == 0
    assert Benutzer.objects.filter(username="demo").exists()


def test_reset_laesst_fremde_daten_unberuehrt():
    fremdes_labor = Labor.objects.create(name="Labor Ohne Demo", kundennummer="L-2001")
    Auftrag.objects.create(
        auftragsnummer="AU-2099-0001",
        labor=fremdes_labor,
        indikation="krone",
        material="zirkon_ml",
        verfahren="fraesen",
        stl_konstruktion="konstruktion.stl",
        wunschtermin=timezone.localdate() + timedelta(days=3),
    )
    seed()

    seed("--reset")

    assert Labor.objects.filter(kundennummer="L-2001").exists()
    assert Auftrag.objects.filter(auftragsnummer="AU-2099-0001").exists()
    assert Labor.objects.filter(kundennummer__startswith=KUNDENNUMMER_PREFIX).count() == 3
