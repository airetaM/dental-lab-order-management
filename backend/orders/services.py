"""Business logic for the Labor-Queue tool.

Rules R1–R8 from ``.github/skills/demo-backend/references/datenmodell.md``,
the status transitions and number assignment live here. Serializers and views
call this service instead of repeating rules. No HTTP, no request, no response.

Errors are raised as ``rest_framework.exceptions.ValidationError`` with a German
message and field reference because the API is the only consumer.
"""

from __future__ import annotations

import logging
from datetime import date, datetime

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from orders.choices import Indication, Material, OrderStatus, Process
from orders.models import Order, StatusEvent

logger = logging.getLogger("orders")

FINAL_STATUSES = frozenset({OrderStatus.COMPLETED, OrderStatus.CANCELLED})

# Deliberately stricter than reality: a transition only in this direction.
ALLOWED_TRANSITIONS = {
    OrderStatus.RECEIVED: {OrderStatus.CHECKED, OrderStatus.CANCELLED},
    OrderStatus.CHECKED: {OrderStatus.IN_PRODUCTION, OrderStatus.CANCELLED},
    OrderStatus.IN_PRODUCTION: {OrderStatus.REWORK, OrderStatus.CANCELLED},
    OrderStatus.REWORK: {OrderStatus.SHIPPED},
    OrderStatus.SHIPPED: {OrderStatus.COMPLETED},
    OrderStatus.COMPLETED: set(),
    OrderStatus.CANCELLED: set(),
}

# Simplification: this matrix is stricter than reality.
ALLOWED_PROCESSES = {
    Material.ZIRCONIA_ML: {Process.MILLING},
    Material.COCR: {Process.MILLING, Process.SLM},
    Material.COCR_HYBRID: {Process.HYBRID},
    Material.TITANIUM: {Process.MILLING, Process.SLM},
    Material.PEEK: {Process.MILLING},
    Material.PMMA: {Process.MILLING},
    Material.GOLD: {Process.MILLING},
}

# Angulated channels are only relevant for these restorations.
ANGULATION_INDICATIONS = frozenset({Indication.BAR, Indication.SCREWED_BRIDGE, Indication.ABUTMENT})

MAX_COMMENT_LENGTH = 200

# Fields that the service sets itself when creating an order.
SERVICE_MANAGED_FIELDS = frozenset(
    {
        "id",
        "order_number",
        "status",
        "created_at",
        "updated_at",
        "completed_at",
    }
)

ORDER_FIELDS = frozenset(field.name for field in Order._meta.fields) - SERVICE_MANAGED_FIELDS


def _value(data: dict, order: Order | None, field: str):
    """Input value, otherwise the existing value of the order (for PATCH)."""
    if field in data:
        return data[field]
    return getattr(order, field) if order is not None else None


def _as_date(value) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None
    return None


def validate_order(data: dict, order: Order | None = None) -> dict[str, list[str]]:
    """Validate an order against R1–R5 and return field errors.

    Pure: no writes, no side effects. If a field is missing from ``data``,
    the value of the given order applies (partial update via PATCH).
    """
    indication = _value(data, order, "indication")
    material = _value(data, order, "material")
    process = _value(data, order, "process")
    stl_mouth_situation = (_value(data, order, "stl_mouth_situation") or "").strip()
    stl_construction = (_value(data, order, "stl_construction") or "").strip()
    angulation = _value(data, order, "angulation_degrees")
    requested_date = _as_date(_value(data, order, "requested_date"))

    errors: dict[str, list[str]] = {}

    if not stl_construction:
        errors["stl_construction"] = ["Die STL der Konstruktion ist erforderlich."]

    if indication == Indication.TELESCOPE and not stl_mouth_situation:
        errors["stl_mouth_situation"] = [
            "Teleskoparbeiten benötigen die STL der Mundsituation – "
            "das Primärteil wird daraus berechnet."
        ]

    allowed = ALLOWED_PROCESSES.get(material)
    if allowed is not None and process in Process.values and process not in allowed:
        possible = ", ".join(Process(value).label for value in Process.values if value in allowed)
        errors["process"] = [
            f"{Material(material).label} wird nicht im Verfahren "
            f"{Process(process).label} gefertigt. Möglich: {possible}."
        ]

    if angulation is not None:
        if indication not in ANGULATION_INDICATIONS:
            errors["angulation_degrees"] = [
                "Angulation ist nur bei verschraubten Arbeiten relevant."
            ]
        elif not isinstance(angulation, int) or not 0 <= angulation <= 28:
            errors["angulation_degrees"] = ["Angulierte Kanäle sind bis 28° möglich."]

    if requested_date is not None and requested_date < timezone.localdate():
        errors["requested_date"] = ["Der Wunschtermin liegt in der Vergangenheit."]

    return errors


def _next_order_number(year: int) -> str:
    """Next free number ``AU-<year>-<sequence>``.

    Only call inside ``transaction.atomic()``. The lock only takes effect once
    orders exist for the year; collisions between parallel writers are caught
    by :func:`create_order` with a second attempt. A database sequence would be
    the right choice in production – this is sufficient for the demo.
    """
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


@transaction.atomic
def create_order(*, data: dict) -> Order:
    """Create an order: validate rules, assign a number, write the start event."""
    fields = {field: value for field, value in data.items() if field in ORDER_FIELDS}

    errors = validate_order(fields)
    if errors:
        raise ValidationError(errors)

    year = timezone.localdate().year
    order: Order | None = None
    for attempt in range(2):
        number = _next_order_number(year)
        try:
            # Savepoint: a number collision only rolls back this attempt.
            with transaction.atomic():
                order = Order.objects.create(order_number=number, **fields)
        except IntegrityError:
            logger.warning("order_number_collision number=%s attempt=%d", number, attempt + 1)
            continue
        break

    if order is None:
        raise ValidationError(
            {"order_number": ["Die Auftragsnummer konnte nicht vergeben werden."]}
        )

    StatusEvent.objects.create(
        order=order,
        to_status=OrderStatus.RECEIVED,
        comment="Auftrag angelegt.",
    )
    logger.info("order_created order=%s", order.order_number)
    return order


@transaction.atomic
def change_status(*, order: Order, target: str, comment: str = "") -> Order:
    """Change the status per R6–R8 and write exactly one ``StatusEvent``."""
    previous = order.status
    comment = (comment or "").strip()

    if previous in FINAL_STATUSES:
        message = (
            "Der Auftrag ist bereits abgeschlossen."
            if previous == OrderStatus.COMPLETED
            else "Der Auftrag ist storniert."
        )
        logger.warning(
            "status_change_rejected order=%s from=%s to=%s reason=final_status",
            order.order_number,
            previous,
            target,
        )
        raise ValidationError({"status": [message]})

    if target not in OrderStatus.values:
        logger.warning(
            "status_change_rejected order=%s from=%s to=%s reason=unknown",
            order.order_number,
            previous,
            target,
        )
        raise ValidationError({"status": ["Unbekannter Status."]})

    if target not in ALLOWED_TRANSITIONS.get(previous, set()):
        logger.warning(
            "status_change_rejected order=%s from=%s to=%s reason=transition",
            order.order_number,
            previous,
            target,
        )
        raise ValidationError(
            {
                "status": [
                    f"Von {order.get_status_display()} ist kein Wechsel nach "
                    f"{OrderStatus(target).label} möglich."
                ]
            }
        )

    if target == OrderStatus.CANCELLED and not comment:
        raise ValidationError({"comment": ["Bitte einen Grund für die Stornierung angeben."]})

    if len(comment) > MAX_COMMENT_LENGTH:
        raise ValidationError(
            {"comment": [f"Der Kommentar darf höchstens {MAX_COMMENT_LENGTH} Zeichen lang sein."]}
        )

    order.status = target
    if target == OrderStatus.COMPLETED:
        order.completed_at = timezone.now()
    order.save(update_fields=["status", "completed_at", "updated_at"])

    StatusEvent.objects.create(
        order=order,
        from_status=previous,
        to_status=target,
        comment=comment,
    )
    logger.info("status_change order=%s from=%s to=%s", order.order_number, previous, target)
    return order


def get_metrics() -> dict:
    """Queue metrics.

    Every number is produced by its own database query; Python never loops over
    all orders. ``open_by_status`` contains only the non-final states, each as a
    key even when the value is 0.
    """
    today = timezone.localdate()
    open_orders = Order.objects.exclude(status__in=FINAL_STATUSES)

    # order_by() clears Meta.ordering, otherwise the ordering fields end up in GROUP BY.
    by_status = {status: 0 for status in OrderStatus.values if status not in FINAL_STATUSES}
    by_status.update(dict(open_orders.order_by().values_list("status").annotate(count=Count("id"))))
    open_total = open_orders.count()

    express_open = open_orders.filter(priority="express").count()

    duration = Order.objects.filter(completed_at__isnull=False).aggregate(
        average=Avg(
            ExpressionWrapper(F("completed_at") - F("created_at"), output_field=DurationField())
        )
    )["average"]

    return {
        "open_by_status": by_status,
        "open_total": open_total,
        "express_open": express_open,
        "express_share": round(express_open / open_total, 2) if open_total else 0.0,
        "overdue": open_orders.filter(requested_date__lt=today).count(),
        "lead_time_days": round(duration.total_seconds() / 86400, 1) if duration else None,
    }
