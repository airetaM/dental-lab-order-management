# Datenmodell, Regeln und Abfragen

Ergänzt `demo-backend/SKILL.md`. Feldnamen sind Vertragsbestandteil – Änderungen zuerst mit dem Frontend abstimmen.

## ER-Überblick

```mermaid
erDiagram
    LAB ||--o{ ORDER : bestellt
    ORDER ||--o{ STATUS_EVENT : dokumentiert
```

## Choices (`choices.py`)

```python
from django.db import models


class Indication(models.TextChoices):
    CROWN = "crown", "Krone"
    BRIDGE = "bridge", "Brücke"
    TELESCOPE = "telescope", "Teleskop (Kombitechnik)"
    BAR = "bar", "Steg"
    SCREWED_BRIDGE = "screwed_bridge", "Verschraubte Brücke"
    ABUTMENT = "abutment", "Abutment"
    SPLINT = "splint", "Schiene"
    CAST_FRAMEWORK = "cast_framework", "Modellguss"


class Material(models.TextChoices):
    ZIRCONIA_ML = "zirconia_ml", "Zirkon ML"
    COCR = "cocr", "CoCr (gefräst)"
    COCR_HYBRID = "cocr_hybrid", "CoCr Hybrid"
    TITANIUM = "titanium", "Titan"
    PEEK = "peek", "PEEK"
    PMMA = "pmma", "PMMA"
    GOLD = "gold", "Gold"


class Process(models.TextChoices):
    MILLING = "milling", "Fräsen"
    SLM = "slm", "SLM"
    HYBRID = "hybrid", "Hybrid (SLM + Nachfräsen)"


class Priority(models.TextChoices):
    NORMAL = "normal", "Normal"
    EXPRESS = "express", "Express"


class OrderStatus(models.TextChoices):
    RECEIVED = "received", "Eingegangen"
    CHECKED = "checked", "Geprüft"
    IN_PRODUCTION = "in_production", "In Fertigung"
    REWORK = "rework", "Nacharbeit"
    SHIPPED = "shipped", "Versandt"
    COMPLETED = "completed", "Abgeschlossen"
    CANCELLED = "cancelled", "Storniert"
```

Werte sind `snake_case` und identisch mit dem API-Vertrag. Labels nur hier – nicht im Frontend duplizieren.

## Lab

```python
from django.db import models
from django.db.models import Q


class Lab(models.Model):
    name = models.CharField(max_length=120, unique=True)
    customer_number = models.CharField(max_length=12, unique=True)
    city = models.CharField(max_length=80, blank=True)
    contact_person = models.CharField(max_length=120, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "Labor"
        verbose_name_plural = "Labore"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.customer_number})"
```

## Order

```python
class Order(models.Model):
    order_number = models.CharField(max_length=14, unique=True, editable=False)
    lab = models.ForeignKey(Lab, on_delete=models.PROTECT, related_name="orders")

    indication = models.CharField(max_length=20, choices=Indication.choices)
    material = models.CharField(max_length=24, choices=Material.choices)
    process = models.CharField(max_length=12, choices=Process.choices)

    stl_mouth_situation = models.CharField(max_length=200, blank=True)
    stl_construction = models.CharField(max_length=200)
    dental_aid = models.CharField(max_length=160, blank=True)
    angulation_degrees = models.PositiveSmallIntegerField(null=True, blank=True)

    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.NORMAL)
    requested_date = models.DateField()
    status = models.CharField(max_length=20, choices=OrderStatus.choices, default=OrderStatus.RECEIVED)
    comment = models.TextField(blank=True, max_length=500)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["requested_date", "order_number"]
        indexes = [
            models.Index(fields=["status", "requested_date"], name="order_status_date_idx"),
            models.Index(fields=["process"], name="order_process_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(angulation_degrees__isnull=True)
                | Q(angulation_degrees__gte=0, angulation_degrees__lte=28),
                name="angulation_between_0_and_28",
            ),
        ]

    def __str__(self):
        return f"{self.order_number} – {self.get_indication_display()}"
```

- `completed_at` wird im Service gesetzt, sobald `completed` erreicht ist (Grundlage für `lead_time_days`); bei `cancelled` bleibt es leer.
- `status` bewusst **ohne** eigenen Index: er ist die erste Spalte des kombinierten Index.
- `comment` max. 500 Zeichen, in der API mit gleicher Grenze geprüft.

## StatusEvent

```python
class StatusEvent(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    from_status = models.CharField(max_length=20, choices=OrderStatus.choices, blank=True)
    to_status = models.CharField(max_length=20, choices=OrderStatus.choices)
    comment = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        verbose_name = "Statusereignis"
        verbose_name_plural = "Statusereignisse"
```

Nur anhängen. Admin: `has_add_permission = has_change_permission = has_delete_permission = False` für fremde Ereignisse bzw. Inline ohne Änderungsrechte. Ein Ereignis wird **nie** nachträglich verändert.

## Regeln

| # | Prüfung | Meldung (Vertrag) | Ort |
|---|---|---|---|
| R1 | `stl_construction` nicht leer | „Die STL der Konstruktion ist erforderlich." | `validate_order` |
| R2 | Teleskop ⇒ `stl_mouth_situation` | „Teleskoparbeiten benötigen die STL der Mundsituation – das Primärteil wird daraus berechnet." | `validate_order` |
| R3 | Material × Verfahren laut Matrix | „{Material} wird nicht im Verfahren {Verfahren} gefertigt. Möglich: {liste}." | `validate_order` |
| R4 | Angulation 0–28, nur bei `bar`, `screwed_bridge`, `abutment` | „Angulierte Kanäle sind bis 28° möglich." / „Angulation ist nur bei verschraubten Arbeiten relevant." | `validate_order` |
| R5 | `requested_date >= heute` | „Der Wunschtermin liegt in der Vergangenheit." | `validate_order` |
| R6 | Übergang laut Tabelle | „Von {von} ist kein Wechsel nach {nach} möglich." | `change_status` |
| R7 | `cancelled` nur mit Kommentar | „Bitte einen Grund für die Stornierung angeben." | `change_status` |
| R8 | Endzustand ist endgültig | „Der Auftrag ist bereits abgeschlossen." / „Der Auftrag ist storniert." | `change_status` |

R4 gilt auch bei Änderung über `PATCH`; R5 ebenso.

### Material × Verfahren (Code)

```python
ALLOWED_PROCESSES = {
    Material.ZIRCONIA_ML: {Process.MILLING},
    Material.COCR: {Process.MILLING, Process.SLM},
    Material.COCR_HYBRID: {Process.HYBRID},
    Material.TITANIUM: {Process.MILLING, Process.SLM},
    Material.PEEK: {Process.MILLING},
    Material.PMMA: {Process.MILLING},
    Material.GOLD: {Process.MILLING},
}
```

Diese Matrix ist bewusst strenger als die Wirklichkeit (Vereinfachung) – als solche kennzeichnen.

## Service-Schnittstellen

```python
def validate_order(data: dict, order: Order | None = None) -> dict[str, list[str]]: ...
def create_order(*, data: dict) -> Order: ...
def change_status(*, order: Order, target: str, comment: str = "") -> Order: ...
def get_metrics() -> dict: ...
def _next_order_number(year: int) -> str: ...
```

`validate_order` ist rein: keine Schreibzugriffe, keine Seiteneffekte, daher direkt testbar. `data` enthält bereits validierte Werte (Modellinstanzen/Enums), keine Strings aus dem Request.

### Nummernvergabe

```python
def _next_order_number(year: int) -> str:
    prefix = f"AU-{year}-"
    last = (
        Order.objects.select_for_update()
        .filter(order_number__startswith=prefix)
        .order_by("-order_number")
        .values_list("order_number", flat=True)
        .first()
    )
    sequence = int(last.rsplit("-", 1)[1]) + 1 if last else 1
    return f"{prefix}{sequence:04d}"
```

Nur innerhalb `transaction.atomic()`. Grenze dokumentieren: bei parallelen Schreibern nicht kollisionsfrei – für die Demo ausreichend, produktiv Datenbanksequenz.

## Kennzahlen

```python
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F
from django.utils import timezone
from orders.choices import OrderStatus, Priority

FINAL_STATUSES = {OrderStatus.COMPLETED, OrderStatus.CANCELLED}


def get_metrics() -> dict:
    today = timezone.localdate()
    open_orders = Order.objects.exclude(status__in=FINAL_STATUSES)
    by_status = {s: 0 for s in OrderStatus.values if s not in FINAL_STATUSES}
    by_status.update(dict(open_orders.values_list("status").annotate(count=Count("id"))))
    open_total = open_orders.count()
    express = open_orders.filter(priority=Priority.EXPRESS).count()
    duration = Order.objects.filter(completed_at__isnull=False).aggregate(
        average=Avg(
            ExpressionWrapper(
                F("completed_at") - F("created_at"), output_field=DurationField()
            )
        )
    )["average"]
    return {
        "open_by_status": by_status,
        "open_total": open_total,
        "express_open": express,
        "express_share": round(express / open_total, 2) if open_total else 0.0,
        "overdue": open_orders.filter(requested_date__lt=today).count(),
        "lead_time_days": round(duration.total_seconds() / 86400, 1) if duration else None,
    }
```

## Seed-Daten (`seed_demo.py`)

| Datensatz | Anzahl | Details |
|---|---|---|
| Labore | 3 | `L-1001` Labor Nordlicht (Kiel), `L-1002` Labor Rheinaue (Bonn), `L-1003` Labor Alpenblick (Rosenheim) |
| Aufträge | 12 | alle sieben Status mindestens einmal |
| Teleskop-Aufträge | 2 | jeweils mit Mundsituation (gültig) |
| Express | 3 | einer davon überfällig |
| Ereignisse | je Auftrag | lückenlose Kette `received → … → aktueller Status` |

Ablauf:

1. `--reset`: Aufträge der Demo-Labore und deren Ereignisse löschen (CASCADE), Labore mit `customer_number__startswith="L-10"` löschen
2. Labore anlegen (`get_or_create`)
3. Aufträge mit fortlaufenden Nummern **über den Service** anlegen – so entstehen gültige Daten und passende Ereignisse
4. Statuskette je Auftrag als Ereignisse nachbilden
5. Zusammenfassung ausgeben

Der Fehlerfall (Teleskop ohne Mundsituation) wird **nicht** in der Datenbank abgelegt, sondern in der Demo über das Formular erzeugt und in `test_business_logic.py` geprüft. Die Datenbank enthält nur regelkonforme Aufträge – der Seed erzeugt damit einen konsistenten Zustand.

## Admin (nur Debug/Demo)

```python
@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "order_number", "lab", "indication", "process", "status", "requested_date", "priority"
    )
    list_filter = ("status", "process", "priority")
    search_fields = ("order_number", "lab__name", "dental_aid")
    readonly_fields = ("order_number", "created_at", "updated_at", "completed_at")
    inlines = [StatusEventInline]
```

Status im Admin nicht editierbar machen (sonst entstehen Wechsel ohne Ereignis). `has_delete_permission` für `Order` = `False`.

## Typische Abfragen (zum Nachschlagen)

| Zweck | QuerySet |
|---|---|
| Queue mit Labor | `Order.objects.select_related("lab").exclude(status__in=FINAL_STATUSES)` |
| Detail mit Verlauf | `Order.objects.select_related("lab").prefetch_related("events").get(order_number=...)` |
| Überfällig | `open_orders.filter(requested_date__lt=timezone.localdate())` |
| Je Status | `open_orders.values("status").annotate(count=Count("id"))` |
| Durchlaufzeit | `Avg(F("completed_at") - F("created_at"))` |
| Suche | `Q(order_number__icontains=...) | Q(dental_aid__icontains=...) | Q(lab__name__icontains=...)` |
