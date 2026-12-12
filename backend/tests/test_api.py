"""Tests der API: Liste, Filter, Suche, Sortierung, Detail, Anlegen,
Statuswechsel, Stammdaten und Kennzahlen.

Geprüft wird der Vertrag – Statuscodes, Feldnamen, Fehlerformat, Paginierung –
nicht die interne Implementierung.
"""

import itertools
from datetime import date, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from auftraege.choices import AuftragStatus, Indikation, Material, Prioritaet, Verfahren
from auftraege.models import Auftrag, Labor, StatusEreignis

pytestmark = pytest.mark.django_db

Benutzer = get_user_model()

AUFTRAEGE = "/api/auftraege/"
LABORE = "/api/labore/"
KENNZAHLEN = "/api/kennzahlen/"

PASSWORT = "labor-queue-2026"


@pytest.fixture
def api():
    benutzer = Benutzer.objects.create_user(username="api-tester", password=PASSWORT)
    token = Token.objects.create(user=benutzer)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    return client


@pytest.fixture
def labor():
    return Labor.objects.create(name="Zahntechnik Testdorf", kundennummer="L-9001")


@pytest.fixture
def zweites_labor():
    return Labor.objects.create(
        name="Dentalstudio Teststadt", kundennummer="L-9002", aktiv=False
    )


@pytest.fixture
def auftrag_factory(labor):
    zaehler = itertools.count(1)

    def _anlegen(**abweichungen):
        werte = {
            "auftragsnummer": f"AU-2099-{next(zaehler):04d}",
            "labor": labor,
            "indikation": Indikation.KRONE,
            "material": Material.ZIRKON_ML,
            "verfahren": Verfahren.FRAESEN,
            "stl_konstruktion": "konstruktion.stl",
            "prioritaet": Prioritaet.NORMAL,
            "wunschtermin": date(2099, 1, 1),
            "status": AuftragStatus.EINGEGANGEN,
        }
        werte.update(abweichungen)
        auftrag = Auftrag.objects.create(**werte)
        StatusEreignis.objects.create(
            auftrag=auftrag, nach_status=AuftragStatus.EINGEGANGEN
        )
        return auftrag

    return _anlegen


def _eingabe(labor_id, **abweichungen):
    daten = {
        "labor": labor_id,
        "indikation": Indikation.KRONE,
        "material": Material.ZIRKON_ML,
        "verfahren": Verfahren.FRAESEN,
        "stl_konstruktion": "konstruktion.stl",
        "prioritaet": Prioritaet.NORMAL,
        "wunschtermin": "2099-01-01",
    }
    daten.update(abweichungen)
    return daten


# --- Zugriff und Paginierung -------------------------------------------------


def test_liste_ohne_token_wird_abgelehnt():
    antwort = APIClient().get(AUFTRAEGE)

    assert antwort.status_code == 401


def test_liste_ist_paginiert_und_ohne_ereignisse(api, auftrag_factory):
    auftrag_factory()
    auftrag_factory()

    antwort = api.get(AUFTRAEGE)

    assert antwort.status_code == 200
    assert set(antwort.data) == {"count", "next", "previous", "results"}
    assert antwort.data["count"] == 2
    assert len(antwort.data["results"]) == 2
    assert "ereignisse" not in antwort.data["results"][0]


# --- Filter, Suche, Sortierung ----------------------------------------------


def test_liste_filtert_nach_status(api, auftrag_factory):
    offen = auftrag_factory(status=AuftragStatus.EINGEGANGEN)
    auftrag_factory(status=AuftragStatus.IN_FERTIGUNG)

    antwort = api.get(AUFTRAEGE, {"status": "eingegangen"})

    assert antwort.status_code == 200
    assert [zeile["auftragsnummer"] for zeile in antwort.data["results"]] == [
        offen.auftragsnummer
    ]


def test_liste_filtert_nach_verfahren_und_labor(api, auftrag_factory, zweites_labor):
    fraesen = auftrag_factory(verfahren=Verfahren.FRAESEN)
    auftrag_factory(verfahren=Verfahren.SLM, material=Material.TITAN)
    auftrag_factory(
        verfahren=Verfahren.SLM, material=Material.TITAN, labor=zweites_labor
    )

    nach_verfahren = api.get(AUFTRAEGE, {"verfahren": "fraesen"})
    nach_labor = api.get(AUFTRAEGE, {"labor": str(zweites_labor.id)})

    assert [z["auftragsnummer"] for z in nach_verfahren.data["results"]] == [
        fraesen.auftragsnummer
    ]
    assert len(nach_labor.data["results"]) == 1
    assert nach_labor.data["results"][0]["labor"]["id"] == zweites_labor.id


def test_unbekannter_filterwert_wird_abgelehnt(api):
    antwort = api.get(AUFTRAEGE, {"status": "quatsch"})

    assert antwort.status_code == 400
    assert antwort.data["status"] == ["Unbekannter Status: quatsch."]


def test_suche_findet_nummer_und_labor(api, auftrag_factory, zweites_labor):
    gesucht = auftrag_factory()
    auftrag_factory(labor=zweites_labor)

    nach_nummer = api.get(AUFTRAEGE, {"suche": gesucht.auftragsnummer})
    nach_labor = api.get(AUFTRAEGE, {"suche": "testdorf"})

    assert [z["id"] for z in nach_nummer.data["results"]] == [gesucht.id]
    assert [z["id"] for z in nach_labor.data["results"]] == [gesucht.id]


def test_sortierung_nach_wunschtermin(api, auftrag_factory):
    frueh = auftrag_factory(wunschtermin=date(2099, 1, 1))
    spaet = auftrag_factory(wunschtermin=date(2099, 6, 1))

    aufsteigend = api.get(AUFTRAEGE, {"ordering": "wunschtermin"})
    absteigend = api.get(AUFTRAEGE, {"ordering": "-wunschtermin"})

    assert [z["id"] for z in aufsteigend.data["results"]] == [frueh.id, spaet.id]
    assert [z["id"] for z in absteigend.data["results"]] == [spaet.id, frueh.id]


def test_nicht_erlaubte_sortierung_wird_abgelehnt(api):
    antwort = api.get(AUFTRAEGE, {"ordering": "kommentar"})

    assert antwort.status_code == 400
    assert antwort.data["ordering"] == ["Diese Sortierung ist nicht erlaubt."]


# --- Detail ------------------------------------------------------------------


def test_detail_liefert_ereignisse_und_labor(api, auftrag_factory, labor):
    auftrag = auftrag_factory()

    antwort = api.get(f"{AUFTRAEGE}{auftrag.auftragsnummer}/")

    assert antwort.status_code == 200
    assert antwort.data["auftragsnummer"] == auftrag.auftragsnummer
    assert antwort.data["labor"] == {
        "id": labor.id,
        "name": labor.name,
        "kundennummer": labor.kundennummer,
    }
    assert antwort.data["status_anzeige"] == "Eingegangen"
    assert [e["nach_status"] for e in antwort.data["ereignisse"]] == ["eingegangen"]


def test_unbekannter_auftrag_ist_404(api):
    antwort = api.get(f"{AUFTRAEGE}AU-2099-9999/")

    assert antwort.status_code == 404


# --- Anlegen -----------------------------------------------------------------


def test_anlegen_vergibt_nummer_und_schreibt_start_ereignis(api, labor):
    antwort = api.post(
        AUFTRAEGE, _eingabe(labor.id, kommentar="Bitte eilig prüfen."), format="json"
    )

    assert antwort.status_code == 201
    assert antwort.data["auftragsnummer"].startswith(f"AU-{timezone.localdate().year}-")
    assert antwort.data["status"] == AuftragStatus.EINGEGANGEN
    assert antwort.data["kommentar"] == "Bitte eilig prüfen."
    assert [e["nach_status"] for e in antwort.data["ereignisse"]] == ["eingegangen"]
    assert antwort.headers["Location"].endswith(f"/api/auftraege/{antwort.data['auftragsnummer']}/")

    auftrag = Auftrag.objects.get(auftragsnummer=antwort.data["auftragsnummer"])
    assert auftrag.ereignisse.count() == 1


def test_anlegen_ohne_mundsituation_wird_am_feld_abgelehnt(api, labor):
    antwort = api.post(
        AUFTRAEGE,
        _eingabe(
            labor.id,
            indikation=Indikation.TELESKOP,
            material=Material.COCR_HYBRID,
            verfahren=Verfahren.HYBRID,
        ),
        format="json",
    )

    assert antwort.status_code == 400
    assert "Mundsituation" in antwort.data["stl_mundsituation"][0]
    assert Auftrag.objects.count() == 0


def test_anlegen_mit_unbekanntem_labor_wird_am_feld_abgelehnt(api):
    antwort = api.post(AUFTRAEGE, _eingabe(9999), format="json")

    assert antwort.status_code == 400
    assert "labor" in antwort.data
    assert Auftrag.objects.count() == 0


# --- Statuswechsel -----------------------------------------------------------


def test_erlaubter_statuswechsel_schreibt_ereignis(api, auftrag_factory):
    auftrag = auftrag_factory(status=AuftragStatus.EINGEGANGEN)

    antwort = api.post(
        f"{AUFTRAEGE}{auftrag.auftragsnummer}/status/",
        {"status": "geprueft", "kommentar": "Unterlagen vollständig."},
        format="json",
    )

    assert antwort.status_code == 200
    assert antwort.data["status"] == "geprueft"
    assert [e["nach_status"] for e in antwort.data["ereignisse"]] == [
        "eingegangen",
        "geprueft",
    ]

    auftrag.refresh_from_db()
    assert auftrag.status == AuftragStatus.GEPRUEFT
    assert auftrag.ereignisse.count() == 2


def test_verbotener_statuswechsel_wird_abgelehnt(api, auftrag_factory):
    auftrag = auftrag_factory(status=AuftragStatus.EINGEGANGEN)

    antwort = api.post(
        f"{AUFTRAEGE}{auftrag.auftragsnummer}/status/",
        {"status": "abgeschlossen"},
        format="json",
    )

    assert antwort.status_code == 400
    assert antwort.data["status"] == [
        "Von Eingegangen ist kein Wechsel nach Abgeschlossen möglich."
    ]

    auftrag.refresh_from_db()
    assert auftrag.status == AuftragStatus.EINGEGANGEN
    assert auftrag.ereignisse.count() == 1


def test_stornieren_ohne_grund_wird_am_kommentar_abgelehnt(api, auftrag_factory):
    auftrag = auftrag_factory()

    antwort = api.post(
        f"{AUFTRAEGE}{auftrag.auftragsnummer}/status/",
        {"status": "storniert"},
        format="json",
    )

    assert antwort.status_code == 400
    assert antwort.data["kommentar"] == ["Bitte einen Grund für die Stornierung angeben."]
    auftrag.refresh_from_db()
    assert auftrag.status == AuftragStatus.EINGEGANGEN


# --- Stammdaten --------------------------------------------------------------


def test_labore_liste_und_filter_auf_aktive(api, labor, zweites_labor):
    alle = api.get(LABORE)
    aktive = api.get(LABORE, {"aktiv": "true"})
    ungueltig = api.get(LABORE, {"aktiv": "vielleicht"})

    assert alle.status_code == 200
    assert alle.data["count"] == 2
    assert [zeile["kundennummer"] for zeile in aktive.data["results"]] == ["L-9001"]
    assert ungueltig.status_code == 400
    assert ungueltig.data["aktiv"] == ["Erlaubt sind true oder false."]


# --- Kennzahlen --------------------------------------------------------------


def test_kennzahlen_liefern_erwartete_werte(api, auftrag_factory):
    auftrag_factory(status=AuftragStatus.EINGEGANGEN, wunschtermin=date(2020, 1, 1))
    auftrag_factory(
        status=AuftragStatus.GEPRUEFT,
        wunschtermin=date(2099, 1, 1),
        prioritaet=Prioritaet.EXPRESS,
    )
    abgeschlossen = auftrag_factory(status=AuftragStatus.ABGESCHLOSSEN)
    auftrag_factory(status=AuftragStatus.STORNIERT)

    start = timezone.now() - timedelta(days=2)
    Auftrag.objects.filter(pk=abgeschlossen.pk).update(
        erstellt_am=start, abgeschlossen_am=start + timedelta(days=2)
    )

    antwort = api.get(KENNZAHLEN)

    assert antwort.status_code == 200
    assert antwort.data["offen_gesamt"] == 2
    assert antwort.data["offen_je_status"] == {
        "eingegangen": 1,
        "geprueft": 1,
        "in_fertigung": 0,
        "nacharbeit": 0,
        "versandt": 0,
    }
    assert antwort.data["express_offen"] == 1
    assert antwort.data["express_anteil"] == 0.5
    assert antwort.data["ueberfaellig"] == 1
    assert antwort.data["durchlaufzeit_tage"] == 2.0
