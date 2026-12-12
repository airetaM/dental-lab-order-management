"""Fachlogik des Labor-Queue-Tools.

Hier stehen die Regeln R1–R8 aus ``.github/skills/demo-backend/references/datenmodell.md``,
die Statusübergänge und die Nummernvergabe. Serializer und Views rufen diesen
Service auf, statt Regeln zu wiederholen. Kein HTTP, kein Request, keine Response.

Fehler kommen als ``rest_framework.exceptions.ValidationError`` mit deutscher
Meldung und Feldbezug, weil die API der einzige Konsument ist.
"""

from __future__ import annotations

import logging
from datetime import date, datetime

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from auftraege.choices import AuftragStatus, Indikation, Material, Verfahren
from auftraege.models import Auftrag, StatusEreignis

logger = logging.getLogger("auftraege")

ENDZUSTAENDE = frozenset({AuftragStatus.ABGESCHLOSSEN, AuftragStatus.STORNIERT})

# Bewusst strenger als die Wirklichkeit: ein Übergang nur in dieser Richtung.
UEBERGAENGE = {
    AuftragStatus.EINGEGANGEN: {AuftragStatus.GEPRUEFT, AuftragStatus.STORNIERT},
    AuftragStatus.GEPRUEFT: {AuftragStatus.IN_FERTIGUNG, AuftragStatus.STORNIERT},
    AuftragStatus.IN_FERTIGUNG: {AuftragStatus.NACHARBEIT, AuftragStatus.STORNIERT},
    AuftragStatus.NACHARBEIT: {AuftragStatus.VERSANDT},
    AuftragStatus.VERSANDT: {AuftragStatus.ABGESCHLOSSEN},
    AuftragStatus.ABGESCHLOSSEN: set(),
    AuftragStatus.STORNIERT: set(),
}

# Vereinfachung: diese Matrix ist strenger als die Wirklichkeit.
ERLAUBTE_VERFAHREN = {
    Material.ZIRKON_ML: {Verfahren.FRAESEN},
    Material.COCR: {Verfahren.FRAESEN, Verfahren.SLM},
    Material.COCR_HYBRID: {Verfahren.HYBRID},
    Material.TITAN: {Verfahren.FRAESEN, Verfahren.SLM},
    Material.PEEK: {Verfahren.FRAESEN},
    Material.PMMA: {Verfahren.FRAESEN},
    Material.GOLD: {Verfahren.FRAESEN},
}

# Nur bei diesen Arbeiten sind angulierte Kanäle fachlich relevant.
ANGULATION_INDIKATIONEN = frozenset(
    {Indikation.STEG, Indikation.BRUECKE_VERSCHRAUBT, Indikation.ABUTMENT}
)

KOMMENTAR_MAX = 200

# Felder, die der Service beim Anlegen selbst setzt.
NICHT_UEBERNOMMEN = frozenset(
    {
        "id",
        "auftragsnummer",
        "status",
        "erstellt_am",
        "geaendert_am",
        "abgeschlossen_am",
    }
)

AUFTRAG_FELDER = frozenset(feld.name for feld in Auftrag._meta.fields) - NICHT_UEBERNOMMEN


def _wert(daten: dict, auftrag: Auftrag | None, feld: str):
    """Eingabewert, sonst der bestehende Wert des Auftrags (für PATCH)."""
    if feld in daten:
        return daten[feld]
    return getattr(auftrag, feld) if auftrag is not None else None


def _als_datum(wert) -> date | None:
    if isinstance(wert, datetime):
        return wert.date()
    if isinstance(wert, date):
        return wert
    if isinstance(wert, str):
        try:
            return date.fromisoformat(wert)
        except ValueError:
            return None
    return None


def pruefe_auftrag(daten: dict, auftrag: Auftrag | None = None) -> dict[str, list[str]]:
    """Prüft einen Auftrag gegen R1–R5 und gibt Feldfehler zurück.

    Rein: keine Schreibzugriffe, keine Seiteneffekte. Fehlt ein Feld in ``daten``,
    gilt der Wert des übergebenen Auftrags (Teil-Änderung über PATCH).
    """
    indikation = _wert(daten, auftrag, "indikation")
    material = _wert(daten, auftrag, "material")
    verfahren = _wert(daten, auftrag, "verfahren")
    stl_mundsituation = (_wert(daten, auftrag, "stl_mundsituation") or "").strip()
    stl_konstruktion = (_wert(daten, auftrag, "stl_konstruktion") or "").strip()
    angulation = _wert(daten, auftrag, "angulation_grad")
    wunschtermin = _als_datum(_wert(daten, auftrag, "wunschtermin"))

    fehler: dict[str, list[str]] = {}

    if not stl_konstruktion:
        fehler["stl_konstruktion"] = ["Die STL der Konstruktion ist erforderlich."]

    if indikation == Indikation.TELESKOP and not stl_mundsituation:
        fehler["stl_mundsituation"] = [
            "Teleskoparbeiten benötigen die STL der Mundsituation – "
            "das Primärteil wird daraus berechnet."
        ]

    erlaubte = ERLAUBTE_VERFAHREN.get(material)
    if erlaubte is not None and verfahren in Verfahren.values and verfahren not in erlaubte:
        moeglich = ", ".join(
            Verfahren(wert).label for wert in Verfahren.values if wert in erlaubte
        )
        fehler["verfahren"] = [
            f"{Material(material).label} wird nicht im Verfahren "
            f"{Verfahren(verfahren).label} gefertigt. Möglich: {moeglich}."
        ]

    if angulation is not None:
        if indikation not in ANGULATION_INDIKATIONEN:
            fehler["angulation_grad"] = [
                "Angulation ist nur bei verschraubten Arbeiten relevant."
            ]
        elif not isinstance(angulation, int) or not 0 <= angulation <= 28:
            fehler["angulation_grad"] = ["Angulierte Kanäle sind bis 28° möglich."]

    if wunschtermin is not None and wunschtermin < timezone.localdate():
        fehler["wunschtermin"] = ["Der Wunschtermin liegt in der Vergangenheit."]

    return fehler


def _naechste_nummer(jahr: int) -> str:
    """Nächste freie Nummer ``AU-<Jahr>-<laufend>``.

    Nur innerhalb von ``transaction.atomic()`` aufrufen. Die Sperre greift erst,
    wenn für das Jahr schon Aufträge existieren; Kollisionen bei parallelen
    Schreibern fängt :func:`lege_auftrag_an` mit einem zweiten Versuch ab.
    Produktiv wäre eine Datenbanksequenz richtig – für die Demo reicht das.
    """
    prefix = f"AU-{jahr}-"
    letzte = (
        Auftrag.objects.select_for_update()
        .filter(auftragsnummer__startswith=prefix)
        .order_by("-auftragsnummer")
        .values_list("auftragsnummer", flat=True)
        .first()
    )
    laufend = int(letzte.rsplit("-", 1)[1]) + 1 if letzte else 1
    return f"{prefix}{laufend:04d}"


@transaction.atomic
def lege_auftrag_an(*, daten: dict) -> Auftrag:
    """Legt einen Auftrag an: Regeln prüfen, Nummer vergeben, Start-Ereignis schreiben."""
    felder = {feld: wert for feld, wert in daten.items() if feld in AUFTRAG_FELDER}

    fehler = pruefe_auftrag(felder)
    if fehler:
        raise ValidationError(fehler)

    jahr = timezone.localdate().year
    auftrag: Auftrag | None = None
    for versuch in range(2):
        nummer = _naechste_nummer(jahr)
        try:
            # Savepoint: eine Kollision bei der Nummer rollt nur diesen Versuch zurück.
            with transaction.atomic():
                auftrag = Auftrag.objects.create(auftragsnummer=nummer, **felder)
        except IntegrityError:
            logger.warning(
                "auftragsnummer_kollision nummer=%s versuch=%d", nummer, versuch + 1
            )
            continue
        break

    if auftrag is None:
        raise ValidationError(
            {"auftragsnummer": ["Die Auftragsnummer konnte nicht vergeben werden."]}
        )

    StatusEreignis.objects.create(
        auftrag=auftrag,
        nach_status=AuftragStatus.EINGEGANGEN,
        kommentar="Auftrag angelegt.",
    )
    logger.info("auftrag_angelegt auftrag=%s", auftrag.auftragsnummer)
    return auftrag


@transaction.atomic
def wechsle_status(*, auftrag: Auftrag, ziel: str, kommentar: str = "") -> Auftrag:
    """Wechselt den Status nach R6–R8 und schreibt genau ein ``StatusEreignis``."""
    von = auftrag.status
    kommentar = (kommentar or "").strip()

    if von in ENDZUSTAENDE:
        meldung = (
            "Der Auftrag ist bereits abgeschlossen."
            if von == AuftragStatus.ABGESCHLOSSEN
            else "Der Auftrag ist storniert."
        )
        logger.warning(
            "status_wechsel_abgelehnt auftrag=%s von=%s nach=%s grund=endzustand",
            auftrag.auftragsnummer,
            von,
            ziel,
        )
        raise ValidationError({"status": [meldung]})

    if ziel not in AuftragStatus.values:
        logger.warning(
            "status_wechsel_abgelehnt auftrag=%s von=%s nach=%s grund=unbekannt",
            auftrag.auftragsnummer,
            von,
            ziel,
        )
        raise ValidationError({"status": ["Unbekannter Status."]})

    if ziel not in UEBERGAENGE.get(von, set()):
        logger.warning(
            "status_wechsel_abgelehnt auftrag=%s von=%s nach=%s grund=uebergang",
            auftrag.auftragsnummer,
            von,
            ziel,
        )
        raise ValidationError(
            {
                "status": [
                    f"Von {auftrag.get_status_display()} ist kein Wechsel nach "
                    f"{AuftragStatus(ziel).label} möglich."
                ]
            }
        )

    if ziel == AuftragStatus.STORNIERT and not kommentar:
        raise ValidationError(
            {"kommentar": ["Bitte einen Grund für die Stornierung angeben."]}
        )

    if len(kommentar) > KOMMENTAR_MAX:
        raise ValidationError(
            {"kommentar": [f"Der Kommentar darf höchstens {KOMMENTAR_MAX} Zeichen lang sein."]}
        )

    auftrag.status = ziel
    if ziel == AuftragStatus.ABGESCHLOSSEN:
        auftrag.abgeschlossen_am = timezone.now()
    auftrag.save(update_fields=["status", "abgeschlossen_am", "geaendert_am"])

    StatusEreignis.objects.create(
        auftrag=auftrag,
        von_status=von,
        nach_status=ziel,
        kommentar=kommentar,
    )
    logger.info(
        "status_wechsel auftrag=%s von=%s nach=%s", auftrag.auftragsnummer, von, ziel
    )
    return auftrag


def kennzahlen() -> dict:
    """Kennzahlen der Queue.

    Jede Zahl entsteht mit einer eigenen Datenbankabfrage; es wird nie über alle
    Aufträge in Python gelaufen. ``offen_je_status`` enthält nur die nicht
    abgeschlossenen Zustände, jeweils auch dann als Schlüssel, wenn der Wert 0 ist.
    """
    heute = timezone.localdate()
    offene = Auftrag.objects.exclude(status__in=ENDZUSTAENDE)

    # order_by() löscht Meta.ordering, sonst wandern die Sortierfelder in GROUP BY.
    je_status = {status: 0 for status in AuftragStatus.values if status not in ENDZUSTAENDE}
    je_status.update(dict(offene.order_by().values_list("status").annotate(anzahl=Count("id"))))
    offen_gesamt = offene.count()

    express_offen = offene.filter(prioritaet="express").count()

    dauer = Auftrag.objects.filter(abgeschlossen_am__isnull=False).aggregate(
        mittel=Avg(
            ExpressionWrapper(
                F("abgeschlossen_am") - F("erstellt_am"), output_field=DurationField()
            )
        )
    )["mittel"]

    return {
        "offen_je_status": je_status,
        "offen_gesamt": offen_gesamt,
        "express_offen": express_offen,
        "express_anteil": round(express_offen / offen_gesamt, 2) if offen_gesamt else 0.0,
        "ueberfaellig": offene.filter(wunschtermin__lt=heute).count(),
        "durchlaufzeit_tage": round(dauer.total_seconds() / 86400, 1) if dauer else None,
    }

