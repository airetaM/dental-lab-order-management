"""Translate query parameters of the order list into a QuerySet.

Only filters, search and ordering live here – no business rules. Unknown
parameters are ignored; invalid values produce ``400`` with a German message
on the parameter that caused it.
"""

from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from orders.choices import Indication, Material, OrderStatus, Priority, Process
from orders.services import FINAL_STATUSES

# Whitelist: only these fields are sortable, each ascending and descending.
ALLOWED_ORDERINGS = frozenset(
    field
    for name in ("requested_date", "created_at", "order_number", "status", "priority")
    for field in (name, f"-{name}")
)

# Parameters with a fixed list of values: parameter -> (allowed values, German label)
CHOICE_FILTERS = {
    "process": (Process.values, "Verfahren"),
    "material": (Material.values, "Material"),
    "indication": (Indication.values, "Indikation"),
    "priority": (Priority.values, "Priorität"),
}


def _status_values(raw: str) -> list[str]:
    values = [value.strip() for value in raw.split(",") if value.strip()]
    unknown = sorted(set(values) - set(OrderStatus.values))
    if unknown:
        raise ValidationError({"status": [f"Unbekannter Status: {', '.join(unknown)}."]})
    return values


def filter_orders(queryset, params):
    """Apply ``status``, choice filters, ``lab``, ``search``, ``overdue``
    and ``ordering``. Returns the filtered QuerySet."""
    if raw := params.get("status"):
        queryset = queryset.filter(status__in=_status_values(raw))

    for field, (allowed, label) in CHOICE_FILTERS.items():
        value = params.get(field)
        if not value:
            continue
        if value not in allowed:
            raise ValidationError({field: [f"Unbekannter Wert für {label}: {value}."]})
        queryset = queryset.filter(**{field: value})

    if lab := params.get("lab"):
        if not lab.isdigit():
            raise ValidationError({"lab": ["Die Labor-ID muss eine Zahl sein."]})
        queryset = queryset.filter(lab_id=int(lab))

    if search := (params.get("search") or "").strip():
        queryset = queryset.filter(
            Q(order_number__icontains=search)
            | Q(lab__name__icontains=search)
            | Q(dental_aid__icontains=search)
            | Q(comment__icontains=search)
        )

    if params.get("overdue") == "true":
        queryset = queryset.exclude(status__in=FINAL_STATUSES).filter(
            requested_date__lt=timezone.localdate()
        )

    if ordering := params.get("ordering"):
        if ordering not in ALLOWED_ORDERINGS:
            raise ValidationError({"ordering": ["Diese Sortierung ist nicht erlaubt."]})
        # Secondary key keeps the order stable for equal values.
        queryset = queryset.order_by(ordering, "order_number")

    return queryset
