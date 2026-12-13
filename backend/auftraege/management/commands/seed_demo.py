"""Management-Command ``seed_demo``: Demo-Daten für die Vorführung anlegen.

Der Command legt drei erfundene Labore, zwölf Aufträge über alle Status und das
Testkonto ``demo`` an. Auftragsnummern, Statusregeln und Ereignisse kommen aus
``auftraege.services`` – der Seed erzeugt damit dieselben Daten wie die API und
pflegt keine zweite Kopie der Fachlogik.

Idempotent: ohne ``--reset`` prüft der Command, ob Demo-Labore (Kundennummer
``L-10…``) existieren, und ändert dann nichts mehr. ``--reset`` löscht genau
diese Demo-Daten und legt sie neu an.
"""

from __future__ import annotations

import logging
from collections import Counter
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from rest_framework.authtoken.models import Token

from auftraege import services
from auftraege.choices import AuftragStatus, Indikation, Material, Prioritaet, Verfahren
from auftraege.models import Auftrag, Labor

logger = logging.getLogger("auftraege")

KUNDENNUMMER_PREFIX = "L-10"
DEMO_BENUTZER = "demo"
DEMO_PASSWORT = "demo1234"

LABORE = [
    {
        "kundennummer": "L-1001",
        "name": "Labor Nordlicht",
        "ort": "Kiel",
        "ansprechpartner": "Frau Ahlers",
    },
    {
        "kundennummer": "L-1002",
        "name": "Labor Rheinaue",
        "ort": "Bonn",
        "ansprechpartner": "Herr Petersen",
    },
    {
        "kundennummer": "L-1003",
        "name": "Labor Alpenblick",
        "ort": "Rosenheim",
        "ansprechpartner": "Frau Sommer",
    },
]

# Statuskette je Auftrag lückenlos als Ereignisse nachbilden.
bis_geprueft = [(AuftragStatus.GEPRUEFT, "Unterlagen und STL vollständig.")]
bis_in_fertigung = [
    *bis_geprueft,
    (AuftragStatus.IN_FERTIGUNG, "In die Fertigung übergeben."),
]
bis_nacharbeit = [
    *bis_in_fertigung,
    (AuftragStatus.NACHARBEIT, "Randschluss muss nachgearbeitet werden."),
]
bis_versandt = [*bis_nacharbeit, (AuftragStatus.VERSANDT, "Fertiggestellt und versandt.")]
bis_abgeschlossen = [
    *bis_versandt,
    (AuftragStatus.ABGESCHLOSSEN, "Rückmeldung des Labors liegt vor."),
]

# ``tage`` ist der Abstand des Wunschtermins zu heute: negativ heißt überfällig.
DEMO_AUFTRAEGE = [
    {
        "labor": "L-1001",
        "indikation": Indikation.KRONE,
        "material": Material.ZIRKON_ML,
        "verfahren": Verfahren.FRAESEN,
        "zahnhilfe": "Krone 16",
        "tage": 7,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": [],
    },
    {
        "labor": "L-1002",
        "indikation": Indikation.BRUECKE,
        "material": Material.COCR,
        "verfahren": Verfahren.SLM,
        "zahnhilfe": "Brücke 24–26",
        "tage": 3,
        "prioritaet": Prioritaet.EXPRESS,
        "schritte": [],
    },
    {
        "labor": "L-1003",
        "indikation": Indikation.MODELLGUSS,
        "material": Material.COCR,
        "verfahren": Verfahren.FRAESEN,
        "zahnhilfe": "Modellguss Oberkiefer",
        "tage": -2,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": [],
    },
    {
        "labor": "L-1001",
        "indikation": Indikation.TELESKOP,
        "material": Material.COCR_HYBRID,
        "verfahren": Verfahren.HYBRID,
        "stl_mundsituation": "mundsituation-43-44.stl",
        "zahnhilfe": "Teleskop 43/44",
        "tage": 10,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": bis_geprueft,
    },
    {
        "labor": "L-1002",
        "indikation": Indikation.STEG,
        "material": Material.TITAN,
        "verfahren": Verfahren.FRAESEN,
        "angulation_grad": 20,
        "zahnhilfe": "Steg Unterkiefer",
        "tage": -5,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": bis_geprueft,
    },
    {
        "labor": "L-1003",
        "indikation": Indikation.ABUTMENT,
        "material": Material.TITAN,
        "verfahren": Verfahren.SLM,
        "angulation_grad": 15,
        "zahnhilfe": "Abutment 11",
        "tage": 14,
        "prioritaet": Prioritaet.EXPRESS,
        "schritte": bis_in_fertigung,
    },
    {
        "labor": "L-1001",
        "indikation": Indikation.SCHIENE,
        "material": Material.PMMA,
        "verfahren": Verfahren.FRAESEN,
        "zahnhilfe": "Schiene Unterkiefer",
        "tage": 5,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": bis_in_fertigung,
    },
    {
        "labor": "L-1002",
        "indikation": Indikation.BRUECKE_VERSCHRAUBT,
        "material": Material.TITAN,
        "verfahren": Verfahren.FRAESEN,
        "angulation_grad": 25,
        "zahnhilfe": "Verschraubte Brücke 14–16",
        "tage": 2,
        "prioritaet": Prioritaet.EXPRESS,
        "schritte": bis_nacharbeit,
    },
    {
        "labor": "L-1003",
        "indikation": Indikation.KRONE,
        "material": Material.GOLD,
        "verfahren": Verfahren.FRAESEN,
        "zahnhilfe": "Krone 36",
        "tage": 4,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": bis_versandt,
    },
    {
        "labor": "L-1001",
        "indikation": Indikation.BRUECKE,
        "material": Material.ZIRKON_ML,
        "verfahren": Verfahren.FRAESEN,
        "zahnhilfe": "Brücke 12–14",
        "tage": 21,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": bis_abgeschlossen,
    },
    {
        "labor": "L-1002",
        "indikation": Indikation.ABUTMENT,
        "material": Material.PEEK,
        "verfahren": Verfahren.FRAESEN,
        "angulation_grad": 10,
        "zahnhilfe": "Abutment 21",
        "tage": 14,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": bis_abgeschlossen,
    },
    {
        "labor": "L-1003",
        "indikation": Indikation.TELESKOP,
        "material": Material.COCR_HYBRID,
        "verfahren": Verfahren.HYBRID,
        "stl_mundsituation": "mundsituation-33-34.stl",
        "zahnhilfe": "Teleskop 33/34",
        "tage": 30,
        "prioritaet": Prioritaet.NORMAL,
        "schritte": [(AuftragStatus.STORNIERT, "Labor hat den Auftrag zurückgezogen.")],
    },
]


def _demo_labore():
    return Labor.objects.filter(kundennummer__startswith=KUNDENNUMMER_PREFIX)


def _demo_daten_loeschen() -> tuple[int, int]:
    """Löscht nur die Demo-Daten (``L-10…`` samt Aufträgen und Ereignissen)."""
    labore = _demo_labore()
    auftraege = Auftrag.objects.filter(labor__in=labore)
    anzahl_auftraege = auftraege.count()
    # Ereignisse gehen per CASCADE mit; Labore sind über PROTECT geschützt und
    # werden erst nach ihren Aufträgen löschbar.
    auftraege.delete()
    anzahl_labore = labore.count()
    labore.delete()
    return anzahl_labore, anzahl_auftraege


def _labore_anlegen() -> dict[str, Labor]:
    labore = {}
    for eintrag in LABORE:
        labor, _ = Labor.objects.get_or_create(
            kundennummer=eintrag["kundennummer"],
            defaults={
                "name": eintrag["name"],
                "ort": eintrag["ort"],
                "ansprechpartner": eintrag["ansprechpartner"],
            },
        )
        labore[labor.kundennummer] = labor
    return labore


def _anlage_termin(wunschtermin: date, heute: date) -> date:
    """Ersatztermin für die Anlage, weil R5 vergangene Wunschtermine ablehnt."""
    return wunschtermin if wunschtermin >= heute else heute + timedelta(days=30)


def _auftraege_anlegen(labore: dict[str, Labor]) -> list[Auftrag]:
    heute = timezone.localdate()
    auftraege = []
    for eintrag in DEMO_AUFTRAEGE:
        wunschtermin = heute + timedelta(days=eintrag["tage"])
        daten = {
            "labor": labore[eintrag["labor"]],
            "indikation": eintrag["indikation"],
            "material": eintrag["material"],
            "verfahren": eintrag["verfahren"],
            "stl_mundsituation": eintrag.get("stl_mundsituation", ""),
            "stl_konstruktion": f"konstruktion-{eintrag['labor']}.stl",
            "zahnhilfe": eintrag["zahnhilfe"],
            "angulation_grad": eintrag.get("angulation_grad"),
            "prioritaet": eintrag["prioritaet"],
            "wunschtermin": _anlage_termin(wunschtermin, heute),
        }
        auftrag = services.lege_auftrag_an(daten=daten)

        for ziel, kommentar in eintrag["schritte"]:
            auftrag = services.wechsle_status(auftrag=auftrag, ziel=ziel, kommentar=kommentar)

        # Zeitreise: R5 verbietet vergangene Wunschtermine bei der Anlage, für die
        # Demo brauchen wir aber überfällige Aufträge. Deshalb wird der Termin
        # erst nach der erfolgreichen Anlage per QuerySet gesetzt.
        if wunschtermin < heute:
            Auftrag.objects.filter(pk=auftrag.pk).update(wunschtermin=wunschtermin)
            auftrag.wunschtermin = wunschtermin

        auftraege.append(auftrag)
    return auftraege


def _konto_anlegen():
    """Legt das Testkonto idempotent an und setzt Passwort und Admin-Rechte.

    ``is_staff`` ist die Bedingung für den Login unter ``/admin/`` (siehe
    ``AdminSite.has_permission``), ``is_superuser`` hebt darin alle
    Rechteprüfungen auf. Beide Flags gehören fest zum Demo-Konto, damit die
    Admin-Sicht ohne ``createsuperuser`` erreichbar ist.
    """
    Benutzer = get_user_model()
    benutzer, angelegt = Benutzer.objects.get_or_create(username=DEMO_BENUTZER)
    benutzer.set_password(DEMO_PASSWORT)
    benutzer.is_staff = True
    benutzer.is_superuser = True
    benutzer.save(update_fields=["password", "is_staff", "is_superuser"])
    Token.objects.get_or_create(user=benutzer)
    return benutzer, angelegt


class Command(BaseCommand):
    help = (
        "Legt Demo-Labore, Demo-Aufträge über alle Status und das Testkonto "
        f"{DEMO_BENUTZER} / {DEMO_PASSWORT} an."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Vorhandene Demo-Daten (Labore L-10…) vorher löschen und neu anlegen.",
        )

    def handle(self, *args, **options):
        if options["reset"]:
            anzahl_labore, anzahl_auftraege = _demo_daten_loeschen()
            self.stdout.write(
                f"Demo-Daten entfernt: {anzahl_labore} Labore, {anzahl_auftraege} Aufträge."
            )
        elif _demo_labore().exists():
            # Konto trotzdem sicherstellen: der Demo-Button im Frontend muss
            # unabhängig vom Zustand der Seed-Daten funktionieren.
            _konto_anlegen()
            vorhandene = Auftrag.objects.filter(labor__in=_demo_labore()).count()
            self.stdout.write(
                self.style.WARNING(
                    "Demo-Daten sind bereits vorhanden "
                    f"({_demo_labore().count()} Labore, {vorhandene} Aufträge) – "
                    "nichts geändert. Mit --reset neu anlegen."
                )
            )
            self._konto_ausgeben()
            return

        with transaction.atomic():
            labore = _labore_anlegen()
            auftraege = _auftraege_anlegen(labore)
            _, konto_angelegt = _konto_anlegen()

        verlauf = Counter(auftrag.status for auftrag in auftraege)
        verteilung = ", ".join(
            f"{AuftragStatus(status).label}: {verlauf[status]}"
            for status in AuftragStatus.values
            if status in verlauf
        )
        ereignisse = sum(auftrag.ereignisse.count() for auftrag in auftraege)

        logger.info(
            "seed_demo angelegt labore=%d auftraege=%d ereignisse=%d konto_angelegt=%s",
            len(labore),
            len(auftraege),
            ereignisse,
            konto_angelegt,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo-Daten angelegt: {len(labore)} Labore, {len(auftraege)} Aufträge, "
                f"{ereignisse} Ereignisse."
            )
        )
        self.stdout.write(f"Statusverteilung: {verteilung}")
        self._konto_ausgeben()

    def _konto_ausgeben(self):
        self.stdout.write(
            f"Testkonto: {DEMO_BENUTZER} / {DEMO_PASSWORT} (Token vorhanden, Zugang zu /admin/)"
        )
