# Datenmodell, Regeln und Abfragen

Ergänzt `demo-backend/SKILL.md`. Feldnamen sind Vertragsbestandteil – Änderungen zuerst mit dem Frontend abstimmen.

## ER-Überblick

```mermaid
erDiagram
    LABOR ||--o{ AUFTRAG : bestellt
    AUFTRAG ||--o{ STATUSEREIGNIS : dokumentiert
```

## Choices (`choices.py`)

```python
from django.db import models


class Indikation(models.TextChoices):
    KRONE = "krone", "Krone"
    BRUECKE = "bruecke", "Brücke"
    TELESKOP = "teleskop", "Teleskop (Kombitechnik)"
    STEG = "steg", "Steg"
    BRUECKE_VERSCHRAUBT = "bruecke_verschraubt", "Verschraubte Brücke"
    ABUTMENT = "abutment", "Abutment"
    SCHIENE = "schiene", "Schiene"
    MODELLGUSS = "modellguss", "Modellguss"


class Material(models.TextChoices):
    ZIRKON_ML = "zirkon_ml", "Zirkon ML"
    COCR = "cocr", "CoCr (gefräst)"
    COCR_HYBRID = "cocr_hybrid", "CoCr Hybrid"
    TITAN = "titan", "Titan"
    PEEK = "peek", "PEEK"
    PMMA = "pmma", "PMMA"
    GOLD = "gold", "Gold"


class Verfahren(models.TextChoices):
    FRAESEN = "fraesen", "Fräsen"
    SLM = "slm", "SLM"
    HYBRID = "hybrid", "Hybrid (SLM + Nachfräsen)"


class Prioritaet(models.TextChoices):
    NORMAL = "normal", "Normal"
    EXPRESS = "express", "Express"


class AuftragStatus(models.TextChoices):
    EINGEGANGEN = "eingegangen", "Eingegangen"
    GEPRUEFT = "geprueft", "Geprüft"
    IN_FERTIGUNG = "in_fertigung", "In Fertigung"
    NACHARBEIT = "nacharbeit", "Nacharbeit"
    VERSANDT = "versandt", "Versandt"
    ABGESCHLOSSEN = "abgeschlossen", "Abgeschlossen"
    STORNIERT = "storniert", "Storniert"
```

Werte sind `snake_case` und identisch mit dem API-Vertrag. Labels nur hier – nicht im Frontend duplizieren.

## Labor

```python
from django.db import models
from django.db.models import Q


class Labor(models.Model):
    name = models.CharField(max_length=120, unique=True)
    kundennummer = models.CharField(max_length=12, unique=True)
    ort = models.CharField(max_length=80, blank=True)
    ansprechpartner = models.CharField(max_length=120, blank=True)
    aktiv = models.BooleanField(default=True)

    class Meta:
        verbose_name = "Labor"
        verbose_name_plural = "Labore"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.kundennummer})"
```

## Auftrag

```python
class Auftrag(models.Model):
    auftragsnummer = models.CharField(max_length=14, unique=True, editable=False)
    labor = models.ForeignKey(Labor, on_delete=models.PROTECT, related_name="auftraege")

    indikation = models.CharField(max_length=20, choices=Indikation.choices)
    material = models.CharField(max_length=24, choices=Material.choices)
    verfahren = models.CharField(max_length=12, choices=Verfahren.choices)

    stl_mundsituation = models.CharField(max_length=200, blank=True)
    stl_konstruktion = models.CharField(max_length=200)
    zahnhilfe = models.CharField(max_length=160, blank=True)
    angulation_grad = models.PositiveSmallIntegerField(null=True, blank=True)

    prioritaet = models.CharField(max_length=10, choices=Prioritaet.choices, default=Prioritaet.NORMAL)
    wunschtermin = models.DateField()
    status = models.CharField(max_length=20, choices=AuftragStatus.choices, default=AuftragStatus.EINGEGANGEN)
    kommentar = models.TextField(blank=True, max_length=500)

    erstellt_am = models.DateTimeField(auto_now_add=True)
    geaendert_am = models.DateTimeField(auto_now=True)
    abgeschlossen_am = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["wunschtermin", "auftragsnummer"]
        indexes = [
            models.Index(fields=["status", "wunschtermin"], name="auftrag_status_termin_idx"),
            models.Index(fields=["verfahren"], name="auftrag_verfahren_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(angulation_grad__isnull=True) | Q(angulation_grad__gte=0, angulation_grad__lte=28),
                name="angulation_zwischen_0_und_28",
            ),
        ]

    def __str__(self):
        return f"{self.auftragsnummer} – {self.get_indikation_display()}"
```

- `abgeschlossen_am` wird im Service gesetzt, sobald `abgeschlossen` erreicht ist (Grundlage für `durchlaufzeit_tage`); bei `storniert` bleibt es leer.
- `status` bewusst **ohne** eigenen Index: er ist die erste Spalte des kombinierten Index.
- `kommentar` max. 500 Zeichen, in der API mit gleicher Grenze geprüft.

## StatusEreignis

```python
class StatusEreignis(models.Model):
    auftrag = models.ForeignKey(Auftrag, on_delete=models.CASCADE, related_name="ereignisse")
    von_status = models.CharField(max_length=20, choices=AuftragStatus.choices, blank=True)
    nach_status = models.CharField(max_length=20, choices=AuftragStatus.choices)
    kommentar = models.CharField(max_length=200, blank=True)
    erstellt_am = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["erstellt_am", "id"]
        verbose_name = "Statusereignis"
        verbose_name_plural = "Statusereignisse"
```

Nur anhängen. Admin: `has_add_permission = has_change_permission = has_delete_permission = False` für fremde Ereignisse bzw. Inline ohne Änderungsrechte. Ein Ereignis wird **nie** nachträglich verändert.

## Regeln

| # | Prüfung | Meldung (Vertrag) | Ort |
|---|---|---|---|
| R1 | `stl_konstruktion` nicht leer | „Die STL der Konstruktion ist erforderlich." | `pruefe_auftrag` |
| R2 | Teleskop ⇒ `stl_mundsituation` | „Teleskoparbeiten benötigen die STL der Mundsituation – das Primärteil wird daraus berechnet." | `pruefe_auftrag` |
| R3 | Material × Verfahren laut Matrix | „{Material} wird nicht im Verfahren {Verfahren} gefertigt. Möglich: {liste}." | `pruefe_auftrag` |
| R4 | Angulation 0–28, nur bei `steg`, `bruecke_verschraubt`, `abutment` | „Angulierte Kanäle sind bis 28° möglich." / „Angulation ist nur bei verschraubten Arbeiten relevant." | `pruefe_auftrag` |
| R5 | `wunschtermin >= heute` | „Der Wunschtermin liegt in der Vergangenheit." | `pruefe_auftrag` |
| R6 | Übergang laut Tabelle | „Von {von} ist kein Wechsel nach {nach} möglich." | `wechsle_status` |
| R7 | `storniert` nur mit Kommentar | „Bitte einen Grund für die Stornierung angeben." | `wechsle_status` |
| R8 | Endzustand ist endgültig | „Der Auftrag ist bereits abgeschlossen." / „Der Auftrag ist storniert." | `wechsle_status` |

R4 gilt auch bei Änderung über `PATCH`; R5 ebenso.

### Material × Verfahren (Code)

```python
ERLAUBTE_VERFAHREN = {
    Material.ZIRKON_ML: {Verfahren.FRAESEN},
    Material.COCR: {Verfahren.FRAESEN, Verfahren.SLM},
    Material.COCR_HYBRID: {Verfahren.HYBRID},
    Material.TITAN: {Verfahren.FRAESEN, Verfahren.SLM},
    Material.PEEK: {Verfahren.FRAESEN},
    Material.PMMA: {Verfahren.FRAESEN},
    Material.GOLD: {Verfahren.FRAESEN},
}
```

Diese Matrix ist bewusst strenger als die Wirklichkeit (Vereinfachung) – als solche kennzeichnen.

## Service-Schnittstellen

```python
def pruefe_auftrag(daten: dict, auftrag: Auftrag | None = None) -> dict[str, list[str]]: ...
def lege_auftrag_an(*, daten: dict) -> Auftrag: ...
def wechsle_status(*, auftrag: Auftrag, ziel: str, kommentar: str = "") -> Auftrag: ...
def kennzahlen() -> dict: ...
def _naechste_nummer(jahr: int) -> str: ...
```

`pruefe_auftrag` ist rein: keine Schreibzugriffe, keine Seiteneffekte, daher direkt testbar. `daten` enthält bereits validierte Werte (Modellinstanzen/Enums), keine Strings aus dem Request.

### Nummernvergabe

```python
def _naechste_nummer(jahr: int) -> str:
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
```

Nur innerhalb `transaction.atomic()`. Grenze dokumentieren: bei parallelen Schreibern nicht kollisionsfrei – für die Demo ausreichend, produktiv Datenbanksequenz.

## Kennzahlen

```python
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F
from django.utils import timezone
from auftraege.choices import AuftragStatus, Prioritaet

ENDZUSTAENDE = {AuftragStatus.ABGESCHLOSSEN, AuftragStatus.STORNIERT}


def kennzahlen() -> dict:
    heute = timezone.localdate()
    offene = Auftrag.objects.exclude(status__in=ENDZUSTAENDE)
    je_status = {s: 0 for s in AuftragStatus.values if s not in ENDZUSTAENDE}
    je_status.update(dict(offene.values_list("status").annotate(anzahl=Count("id"))))
    offen_gesamt = offene.count()
    express = offene.filter(prioritaet=Prioritaet.EXPRESS).count()
    dauer = Auftrag.objects.filter(abgeschlossen_am__isnull=False).aggregate(
        mittel=Avg(ExpressionWrapper(F("abgeschlossen_am") - F("erstellt_am"), output_field=DurationField()))
    )["mittel"]
    return {
        "offen_je_status": je_status,
        "offen_gesamt": offen_gesamt,
        "express_anteil": round(express / offen_gesamt, 2) if offen_gesamt else 0.0,
        "ueberfaellig": offene.filter(wunschtermin__lt=heute).count(),
        "durchlaufzeit_tage": round(dauer.total_seconds() / 86400, 1) if dauer else None,
    }
```

## Seed-Daten (`seed_demo.py`)

| Datensatz | Anzahl | Details |
|---|---|---|
| Labore | 3 | `L-1001` Zahntechnik Bergmann (Bensheim), `L-1002` Dentalstudio Rhein-Main (Mainz), `L-1003` Labor Kessler & Söhne (Darmstadt) |
| Aufträge | 12 | alle Status außer `storniert` mindestens einmal; 2 × `storniert` |
| Teleskop-Aufträge | 3 | 2 mit Mundsituation (gültig), 1 ohne (Fehlerfall für die Demo) |
| Express | 2 | einer davon überfällig |
| Ereignisse | je Auftrag | lückenlose Kette `eingegangen → … → aktueller Status` |

Ablauf:

1. `--reset`: Aufträge der Demo-Labore und deren Ereignisse löschen (CASCADE), Labore mit `kundennummer__startswith="L-10"` löschen
2. Labore anlegen (`get_or_create`)
3. Aufträge mit festem Zufall (`random.Random(42)`) und fortlaufenden Nummern **über den Service** anlegen – so entstehen gültige Daten und passende Ereignisse
4. Fehlende Ereignisse bis zum aktuellen Status ergänzen
5. Zusammenfassung ausgeben

Der Fehlerfall (Teleskop ohne Mundsituation) wird **nicht** in der Datenbank abgelegt, sondern in der Demo über das Formular erzeugt und in `test_regeln.py` geprüft. Die Datenbank enthält nur regelkonforme Aufträge – der Seed erzeugt damit einen konsistenten Zustand.

## Admin (nur Debug/Demo)

```python
@admin.register(Auftrag)
class AuftragAdmin(admin.ModelAdmin):
    list_display = ("auftragsnummer", "labor", "indikation", "verfahren", "status", "wunschtermin", "prioritaet")
    list_filter = ("status", "verfahren", "prioritaet")
    search_fields = ("auftragsnummer", "labor__name", "zahnhilfe")
    readonly_fields = ("auftragsnummer", "erstellt_am", "geaendert_am", "abgeschlossen_am")
    inlines = [StatusEreignisInline]
```

Status im Admin nicht editierbar machen (sonst entstehen Wechsel ohne Ereignis). `has_delete_permission` für `Auftrag` = `False`.

## Typische Abfragen (zum Nachschlagen)

| Zweck | QuerySet |
|---|---|
| Queue mit Labor | `Auftrag.objects.select_related("labor").exclude(status__in=ENDZUSTAENDE)` |
| Detail mit Verlauf | `Auftrag.objects.select_related("labor").prefetch_related("ereignisse").get(auftragsnummer=...)` |
| Überfällig | `offene.filter(wunschtermin__lt=timezone.localdate())` |
| Je Status | `offene.values("status").annotate(anzahl=Count("id"))` |
| Durchlaufzeit | `Avg(F("abgeschlossen_am") - F("erstellt_am"))` |
| Suche | `Q(auftragsnummer__icontains=...) | Q(zahnhilfe__icontains=...) | Q(labor__name__icontains=...)` |
