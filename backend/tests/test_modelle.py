"""Tests für das Datenmodell: Anlegen der Objekte und die Statuskette als Ereignisse.

Die Statusübergänge selbst prüft erst die Fachlogik (Schritt 4). Hier wird nur
festgehalten, dass das Schema die Kette abbilden kann.
"""

import datetime

import pytest

from auftraege.choices import AuftragStatus, Indikation, Material, Verfahren
from auftraege.models import Auftrag, Labor, StatusEreignis

pytestmark = pytest.mark.django_db

STATUSKETTE = [
    AuftragStatus.GEPRUEFT,
    AuftragStatus.IN_FERTIGUNG,
    AuftragStatus.NACHARBEIT,
    AuftragStatus.VERSANDT,
    AuftragStatus.ABGESCHLOSSEN,
]


@pytest.fixture
def labor():
    return Labor.objects.create(
        name="Zahntechnik Testdorf", kundennummer="L-9999", ort="Testdorf"
    )


@pytest.fixture
def auftrag(labor):
    return Auftrag.objects.create(
        auftragsnummer="AU-2099-0001",
        labor=labor,
        indikation=Indikation.TELESKOP,
        material=Material.COCR_HYBRID,
        verfahren=Verfahren.HYBRID,
        stl_mundsituation="mundsituation.stl",
        stl_konstruktion="konstruktion.stl",
        wunschtermin=datetime.date(2099, 1, 1),
    )


def test_neuer_auftrag_startet_mit_status_eingegangen(auftrag, labor):
    assert auftrag.status == AuftragStatus.EINGEGANGEN
    assert auftrag.get_status_display() == "Eingegangen"
    assert labor.auftraege.count() == 1
    assert str(auftrag) == "AU-2099-0001 – Teleskop (Kombitechnik)"


def test_statuskette_wird_als_ereignisse_abgebildet(auftrag):
    StatusEreignis.objects.create(auftrag=auftrag, nach_status=AuftragStatus.EINGEGANGEN)
    vorheriger_status = AuftragStatus.EINGEGANGEN
    for neuer_status in STATUSKETTE:
        StatusEreignis.objects.create(
            auftrag=auftrag, von_status=vorheriger_status, nach_status=neuer_status
        )
        vorheriger_status = neuer_status
    auftrag.status = vorheriger_status
    auftrag.save(update_fields=["status"])

    ereignisse = list(auftrag.ereignisse.all())
    assert [ereignis.nach_status for ereignis in ereignisse] == [
        AuftragStatus.EINGEGANGEN,
        *STATUSKETTE,
    ]
    assert ereignisse[0].von_status == ""
    assert ereignisse[-1].von_status == AuftragStatus.VERSANDT
    assert auftrag.status == AuftragStatus.ABGESCHLOSSEN
