"""Query-Parameter der Auftragsliste in ein QuerySet übersetzen.

Hier stehen nur Filter, Suche und Sortierung – keine Fachregeln. Unbekannte
Parameter werden ignoriert, ungültige Werte führen zu ``400`` mit deutscher
Meldung am Parameter, der die Ursache ist.
"""

from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from auftraege.choices import AuftragStatus, Indikation, Material, Prioritaet, Verfahren
from auftraege.services import ENDZUSTAENDE

# Whitelist: nur diese Felder sind sortierbar, jeweils auf- und absteigend.
ERLAUBTE_ORDERINGS = frozenset(
    feld
    for name in ("wunschtermin", "erstellt_am", "auftragsnummer", "status", "prioritaet")
    for feld in (name, f"-{name}")
)

# Parameter mit fester Werteliste: Parameter -> (erlaubte Werte, deutsche Bezeichnung)
AUSWAHL_FILTER = {
    "verfahren": (Verfahren.values, "Verfahren"),
    "material": (Material.values, "Material"),
    "indikation": (Indikation.values, "Indikation"),
    "prioritaet": (Prioritaet.values, "Priorität"),
}


def _status_werte(roh: str) -> list[str]:
    werte = [wert.strip() for wert in roh.split(",") if wert.strip()]
    unbekannt = sorted(set(werte) - set(AuftragStatus.values))
    if unbekannt:
        raise ValidationError(
            {"status": [f"Unbekannter Status: {', '.join(unbekannt)}."]}
        )
    return werte


def filtere_auftraege(qs, params):
    """Wendet ``status``, Auswahlfilter, ``labor``, ``suche``, ``ueberfaellig``
    und ``ordering`` an. Gibt das gefilterte QuerySet zurück."""
    if roh := params.get("status"):
        qs = qs.filter(status__in=_status_werte(roh))

    for feld, (erlaubte, bezeichnung) in AUSWAHL_FILTER.items():
        wert = params.get(feld)
        if not wert:
            continue
        if wert not in erlaubte:
            raise ValidationError(
                {feld: [f"Unbekannter Wert für {bezeichnung}: {wert}."]}
            )
        qs = qs.filter(**{feld: wert})

    if labor := params.get("labor"):
        if not labor.isdigit():
            raise ValidationError({"labor": ["Die Labor-ID muss eine Zahl sein."]})
        qs = qs.filter(labor_id=int(labor))

    if suche := (params.get("suche") or "").strip():
        qs = qs.filter(
            Q(auftragsnummer__icontains=suche)
            | Q(labor__name__icontains=suche)
            | Q(zahnhilfe__icontains=suche)
            | Q(kommentar__icontains=suche)
        )

    if params.get("ueberfaellig") == "true":
        qs = qs.exclude(status__in=ENDZUSTAENDE).filter(wunschtermin__lt=timezone.localdate())

    if ordering := params.get("ordering"):
        if ordering not in ERLAUBTE_ORDERINGS:
            raise ValidationError(
                {"ordering": ["Diese Sortierung ist nicht erlaubt."]}
            )
        # Zweitschlüssel hält die Reihenfolge bei gleichen Werten stabil.
        qs = qs.order_by(ordering, "auftragsnummer")

    return qs
