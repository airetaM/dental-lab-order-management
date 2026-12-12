"""Tests der Fachlogik: Regeln R1–R8, Statusübergänge und Nummernvergabe."""

import itertools
from datetime import date, timedelta

import pytest
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from auftraege import services
from auftraege.choices import AuftragStatus, Indikation, Material, Prioritaet, Verfahren
from auftraege.models import Auftrag, Labor, StatusEreignis

pytestmark = pytest.mark.django_db


@pytest.fixture
def labor():
    return Labor.objects.create(name="Zahntechnik Testdorf", kundennummer="L-9999")


@pytest.fixture
def auftrag_factory(labor):
    zaehler = itertools.count(1)

    def _anlegen(status=AuftragStatus.EINGEGANGEN):
        auftrag = Auftrag.objects.create(
            auftragsnummer=f"AU-2099-{next(zaehler):04d}",
            labor=labor,
            indikation=Indikation.KRONE,
            material=Material.ZIRKON_ML,
            verfahren=Verfahren.FRAESEN,
            stl_konstruktion="konstruktion.stl",
            prioritaet=Prioritaet.NORMAL,
            wunschtermin=date(2099, 1, 1),
            status=status,
        )
        StatusEreignis.objects.create(
            auftrag=auftrag, nach_status=AuftragStatus.EINGEGANGEN
        )
        return auftrag

    return _anlegen


def _daten(labor, **abweichungen):
    daten = {
        "labor": labor,
        "indikation": Indikation.KRONE,
        "material": Material.ZIRKON_ML,
        "verfahren": Verfahren.FRAESEN,
        "stl_konstruktion": "konstruktion.stl",
        "prioritaet": Prioritaet.NORMAL,
        "wunschtermin": date(2099, 1, 1),
    }
    daten.update(abweichungen)
    return daten


def _meldungen(fehler: ValidationError) -> str:
    teile = []
    for wert in fehler.detail.values():
        if isinstance(wert, list):
            teile.extend(str(eintrag) for eintrag in wert)
        else:
            teile.append(str(wert))
    return " ".join(teile)


ERLAUBTE_KETTE = [
    (AuftragStatus.EINGEGANGEN, AuftragStatus.GEPRUEFT),
    (AuftragStatus.GEPRUEFT, AuftragStatus.IN_FERTIGUNG),
    (AuftragStatus.IN_FERTIGUNG, AuftragStatus.NACHARBEIT),
    (AuftragStatus.NACHARBEIT, AuftragStatus.VERSANDT),
    (AuftragStatus.VERSANDT, AuftragStatus.ABGESCHLOSSEN),
    (AuftragStatus.EINGEGANGEN, AuftragStatus.STORNIERT),
    (AuftragStatus.GEPRUEFT, AuftragStatus.STORNIERT),
    (AuftragStatus.IN_FERTIGUNG, AuftragStatus.STORNIERT),
]


@pytest.mark.parametrize(("von", "nach"), ERLAUBTE_KETTE)
def test_erlaubter_uebergang_schreibt_genau_ein_ereignis(auftrag_factory, von, nach):
    auftrag = auftrag_factory(status=von)
    vorher = auftrag.ereignisse.count()
    kommentar = "Kunde hat abbestellt." if nach == AuftragStatus.STORNIERT else ""

    services.wechsle_status(auftrag=auftrag, ziel=nach, kommentar=kommentar)

    auftrag.refresh_from_db()
    assert auftrag.status == nach
    assert auftrag.ereignisse.count() == vorher + 1
    ereignis = auftrag.ereignisse.last()
    assert ereignis.von_status == von
    assert ereignis.nach_status == nach


def test_verbotener_uebergang_wird_mit_deutscher_meldung_abgelehnt(auftrag_factory):
    auftrag = auftrag_factory(status=AuftragStatus.EINGEGANGEN)
    ereignisse_vorher = auftrag.ereignisse.count()

    with pytest.raises(ValidationError) as fehler:
        services.wechsle_status(auftrag=auftrag, ziel=AuftragStatus.VERSANDT)

    assert "Von Eingegangen ist kein Wechsel nach Versandt möglich." in _meldungen(
        fehler.value
    )
    auftrag.refresh_from_db()
    assert auftrag.status == AuftragStatus.EINGEGANGEN
    assert auftrag.ereignisse.count() == ereignisse_vorher


def test_stornieren_ohne_grund_wird_abgelehnt(auftrag_factory):
    auftrag = auftrag_factory(status=AuftragStatus.GEPRUEFT)

    with pytest.raises(ValidationError) as fehler:
        services.wechsle_status(auftrag=auftrag, ziel=AuftragStatus.STORNIERT)

    assert "Bitte einen Grund für die Stornierung angeben." in _meldungen(fehler.value)
    auftrag.refresh_from_db()
    assert auftrag.status == AuftragStatus.GEPRUEFT


@pytest.mark.parametrize(
    ("status", "meldung"),
    [
        (AuftragStatus.ABGESCHLOSSEN, "Der Auftrag ist bereits abgeschlossen."),
        (AuftragStatus.STORNIERT, "Der Auftrag ist storniert."),
    ],
)
def test_endzustand_ist_endgueltig(auftrag_factory, status, meldung):
    auftrag = auftrag_factory(status=status)

    with pytest.raises(ValidationError) as fehler:
        services.wechsle_status(auftrag=auftrag, ziel=AuftragStatus.STORNIERT, kommentar="Grund")

    assert meldung in _meldungen(fehler.value)
    auftrag.refresh_from_db()
    assert auftrag.status == status


def test_abschluss_setzt_abgeschlossen_am(auftrag_factory):
    auftrag = auftrag_factory(status=AuftragStatus.VERSANDT)
    assert auftrag.abgeschlossen_am is None

    services.wechsle_status(auftrag=auftrag, ziel=AuftragStatus.ABGESCHLOSSEN)

    auftrag.refresh_from_db()
    assert auftrag.status == AuftragStatus.ABGESCHLOSSEN
    assert auftrag.abgeschlossen_am is not None


def test_anlegen_erzeugt_start_ereignis_und_nummer(labor):
    auftrag = services.lege_auftrag_an(daten=_daten(labor))

    assert auftrag.status == AuftragStatus.EINGEGANGEN
    ereignisse = list(auftrag.ereignisse.all())
    assert len(ereignisse) == 1
    assert ereignisse[0].von_status == ""
    assert ereignisse[0].nach_status == AuftragStatus.EINGEGANGEN


def test_nummernvergabe_ist_fortlaufend(labor):
    jahr = timezone.localdate().year

    erster = services.lege_auftrag_an(daten=_daten(labor))
    zweiter = services.lege_auftrag_an(daten=_daten(labor))

    assert erster.auftragsnummer == f"AU-{jahr}-0001"
    assert zweiter.auftragsnummer == f"AU-{jahr}-0002"


def test_anlegen_mit_regelverstoss_legt_nichts_an(labor):
    with pytest.raises(ValidationError):
        services.lege_auftrag_an(daten=_daten(labor, stl_konstruktion="  "))

    assert Auftrag.objects.count() == 0


def test_pruefe_auftrag_schreibt_nichts(labor):
    assert services.pruefe_auftrag(_daten(labor)) == {}
    assert Auftrag.objects.count() == 0


def test_pruefe_auftrag_nutzt_bestehende_werte_bei_teil_aenderung(auftrag_factory):
    auftrag = auftrag_factory()

    assert services.pruefe_auftrag({"zahnhilfe": "Bohrhilfe"}, auftrag=auftrag) == {}


def test_fehlende_konstruktions_stl_wird_abgelehnt(labor):
    with pytest.raises(ValidationError) as fehler:
        services.lege_auftrag_an(daten=_daten(labor, stl_konstruktion=""))

    assert "Die STL der Konstruktion ist erforderlich." in _meldungen(fehler.value)


def test_teleskop_ohne_mundsituation_wird_abgelehnt(labor):
    with pytest.raises(ValidationError) as fehler:
        services.lege_auftrag_an(
            daten=_daten(
                labor,
                indikation=Indikation.TELESKOP,
                material=Material.COCR_HYBRID,
                verfahren=Verfahren.HYBRID,
            )
        )

    assert "Mundsituation" in _meldungen(fehler.value)


def test_teleskop_mit_mundsituation_wird_angenommen(labor):
    auftrag = services.lege_auftrag_an(
        daten=_daten(
            labor,
            indikation=Indikation.TELESKOP,
            material=Material.COCR_HYBRID,
            verfahren=Verfahren.HYBRID,
            stl_mundsituation="mundsituation.stl",
        )
    )

    assert auftrag.pk is not None


@pytest.mark.parametrize(
    ("material", "verfahren"),
    [
        (Material.ZIRKON_ML, Verfahren.SLM),
        (Material.COCR_HYBRID, Verfahren.FRAESEN),
        (Material.PMMA, Verfahren.SLM),
    ],
)
def test_unerlaubte_material_verfahren_kombination_wird_abgelehnt(
    labor, material, verfahren
):
    with pytest.raises(ValidationError) as fehler:
        services.lege_auftrag_an(
            daten=_daten(labor, material=material, verfahren=verfahren)
        )

    meldungen = _meldungen(fehler.value)
    assert "wird nicht im Verfahren" in meldungen
    assert "Möglich:" in meldungen


@pytest.mark.parametrize(
    ("material", "verfahren"),
    [
        (Material.ZIRKON_ML, Verfahren.FRAESEN),
        (Material.COCR, Verfahren.SLM),
        (Material.COCR_HYBRID, Verfahren.HYBRID),
        (Material.TITAN, Verfahren.FRAESEN),
    ],
)
def test_erlaubte_material_verfahren_kombination_wird_angenommen(
    labor, material, verfahren
):
    auftrag = services.lege_auftrag_an(
        daten=_daten(labor, material=material, verfahren=verfahren)
    )

    assert auftrag.pk is not None


def test_angulation_bei_nicht_verschraubter_arbeit_wird_abgelehnt(labor):
    with pytest.raises(ValidationError) as fehler:
        services.lege_auftrag_an(
            daten=_daten(labor, indikation=Indikation.KRONE, angulation_grad=12)
        )

    assert "nur bei verschraubten Arbeiten relevant" in _meldungen(fehler.value)


def test_angulation_ueber_28_grad_wird_abgelehnt(labor):
    with pytest.raises(ValidationError) as fehler:
        services.lege_auftrag_an(
            daten=_daten(labor, indikation=Indikation.STEG, angulation_grad=30)
        )

    assert "bis 28° möglich" in _meldungen(fehler.value)


def test_angulation_im_rahmen_wird_angenommen(labor):
    auftrag = services.lege_auftrag_an(
        daten=_daten(labor, indikation=Indikation.STEG, angulation_grad=28)
    )

    assert auftrag.angulation_grad == 28


def test_wunschtermin_in_der_vergangenheit_wird_abgelehnt(labor):
    gestern = timezone.localdate() - timedelta(days=1)

    with pytest.raises(ValidationError) as fehler:
        services.lege_auftrag_an(daten=_daten(labor, wunschtermin=gestern))

    assert "Der Wunschtermin liegt in der Vergangenheit." in _meldungen(fehler.value)
