"""Tests for the business logic: rules R1–R8, status transitions and number assignment."""

import itertools
from datetime import date, timedelta

import pytest
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from orders import services
from orders.choices import Indication, Material, OrderStatus, Priority, Process
from orders.models import Lab, Order, StatusEvent

pytestmark = pytest.mark.django_db


@pytest.fixture
def lab():
    return Lab.objects.create(name="Zahntechnik Testdorf", customer_number="L-9999")


@pytest.fixture
def order_factory(lab):
    counter = itertools.count(1)

    def _create(status=OrderStatus.RECEIVED):
        order = Order.objects.create(
            order_number=f"AU-2099-{next(counter):04d}",
            lab=lab,
            indication=Indication.CROWN,
            material=Material.ZIRCONIA_ML,
            process=Process.MILLING,
            stl_construction="konstruktion.stl",
            priority=Priority.NORMAL,
            requested_date=date(2099, 1, 1),
            status=status,
        )
        StatusEvent.objects.create(order=order, to_status=OrderStatus.RECEIVED)
        return order

    return _create


def _data(lab, **overrides):
    data = {
        "lab": lab,
        "indication": Indication.CROWN,
        "material": Material.ZIRCONIA_ML,
        "process": Process.MILLING,
        "stl_construction": "konstruktion.stl",
        "priority": Priority.NORMAL,
        "requested_date": date(2099, 1, 1),
    }
    data.update(overrides)
    return data


def _messages(error: ValidationError) -> str:
    parts = []
    for value in error.detail.values():
        if isinstance(value, list):
            parts.extend(str(entry) for entry in value)
        else:
            parts.append(str(value))
    return " ".join(parts)


ALLOWED_CHAIN = [
    (OrderStatus.RECEIVED, OrderStatus.CHECKED),
    (OrderStatus.CHECKED, OrderStatus.IN_PRODUCTION),
    (OrderStatus.IN_PRODUCTION, OrderStatus.REWORK),
    (OrderStatus.REWORK, OrderStatus.SHIPPED),
    (OrderStatus.SHIPPED, OrderStatus.COMPLETED),
    (OrderStatus.RECEIVED, OrderStatus.CANCELLED),
    (OrderStatus.CHECKED, OrderStatus.CANCELLED),
    (OrderStatus.IN_PRODUCTION, OrderStatus.CANCELLED),
]


@pytest.mark.parametrize(("previous", "target"), ALLOWED_CHAIN)
def test_allowed_transition_writes_exactly_one_event(order_factory, previous, target):
    order = order_factory(status=previous)
    before = order.events.count()
    comment = "Kunde hat abbestellt." if target == OrderStatus.CANCELLED else ""

    services.change_status(order=order, target=target, comment=comment)

    order.refresh_from_db()
    assert order.status == target
    assert order.events.count() == before + 1
    event = order.events.last()
    assert event.from_status == previous
    assert event.to_status == target


def test_forbidden_transition_is_rejected_with_german_message(order_factory):
    order = order_factory(status=OrderStatus.RECEIVED)
    events_before = order.events.count()

    with pytest.raises(ValidationError) as error:
        services.change_status(order=order, target=OrderStatus.SHIPPED)

    assert "Von Eingegangen ist kein Wechsel nach Versandt möglich." in _messages(error.value)
    order.refresh_from_db()
    assert order.status == OrderStatus.RECEIVED
    assert order.events.count() == events_before


def test_cancelling_without_reason_is_rejected(order_factory):
    order = order_factory(status=OrderStatus.CHECKED)

    with pytest.raises(ValidationError) as error:
        services.change_status(order=order, target=OrderStatus.CANCELLED)

    assert "Bitte einen Grund für die Stornierung angeben." in _messages(error.value)
    order.refresh_from_db()
    assert order.status == OrderStatus.CHECKED


@pytest.mark.parametrize(
    ("status", "message"),
    [
        (OrderStatus.COMPLETED, "Der Auftrag ist bereits abgeschlossen."),
        (OrderStatus.CANCELLED, "Der Auftrag ist storniert."),
    ],
)
def test_final_status_is_final(order_factory, status, message):
    order = order_factory(status=status)

    with pytest.raises(ValidationError) as error:
        services.change_status(order=order, target=OrderStatus.CANCELLED, comment="Grund")

    assert message in _messages(error.value)
    order.refresh_from_db()
    assert order.status == status


def test_completion_sets_completed_at(order_factory):
    order = order_factory(status=OrderStatus.SHIPPED)
    assert order.completed_at is None

    services.change_status(order=order, target=OrderStatus.COMPLETED)

    order.refresh_from_db()
    assert order.status == OrderStatus.COMPLETED
    assert order.completed_at is not None


def test_creation_writes_start_event_and_number(lab):
    order = services.create_order(data=_data(lab))

    assert order.status == OrderStatus.RECEIVED
    events = list(order.events.all())
    assert len(events) == 1
    assert events[0].from_status == ""
    assert events[0].to_status == OrderStatus.RECEIVED


def test_number_assignment_is_sequential(lab):
    year = timezone.localdate().year

    first = services.create_order(data=_data(lab))
    second = services.create_order(data=_data(lab))

    assert first.order_number == f"AU-{year}-0001"
    assert second.order_number == f"AU-{year}-0002"


def test_creation_with_rule_violation_creates_nothing(lab):
    with pytest.raises(ValidationError):
        services.create_order(data=_data(lab, stl_construction="  "))

    assert Order.objects.count() == 0


def test_validate_order_writes_nothing(lab):
    assert services.validate_order(_data(lab)) == {}
    assert Order.objects.count() == 0


def test_validate_order_uses_existing_values_for_partial_update(order_factory):
    order = order_factory()

    assert services.validate_order({"dental_aid": "Bohrhilfe"}, order=order) == {}


def test_missing_construction_stl_is_rejected(lab):
    with pytest.raises(ValidationError) as error:
        services.create_order(data=_data(lab, stl_construction=""))

    assert "Die STL der Konstruktion ist erforderlich." in _messages(error.value)


def test_telescope_without_mouth_situation_is_rejected(lab):
    with pytest.raises(ValidationError) as error:
        services.create_order(
            data=_data(
                lab,
                indication=Indication.TELESCOPE,
                material=Material.COCR_HYBRID,
                process=Process.HYBRID,
            )
        )

    assert "Mundsituation" in _messages(error.value)


def test_telescope_with_mouth_situation_is_accepted(lab):
    order = services.create_order(
        data=_data(
            lab,
            indication=Indication.TELESCOPE,
            material=Material.COCR_HYBRID,
            process=Process.HYBRID,
            stl_mouth_situation="mundsituation.stl",
        )
    )

    assert order.pk is not None


@pytest.mark.parametrize(
    ("material", "process"),
    [
        (Material.ZIRCONIA_ML, Process.SLM),
        (Material.COCR_HYBRID, Process.MILLING),
        (Material.PMMA, Process.SLM),
    ],
)
def test_invalid_material_process_combination_is_rejected(lab, material, process):
    with pytest.raises(ValidationError) as error:
        services.create_order(data=_data(lab, material=material, process=process))

    messages = _messages(error.value)
    assert "wird nicht im Verfahren" in messages
    assert "Möglich:" in messages


@pytest.mark.parametrize(
    ("material", "process"),
    [
        (Material.ZIRCONIA_ML, Process.MILLING),
        (Material.COCR, Process.SLM),
        (Material.COCR_HYBRID, Process.HYBRID),
        (Material.TITANIUM, Process.MILLING),
    ],
)
def test_valid_material_process_combination_is_accepted(lab, material, process):
    order = services.create_order(data=_data(lab, material=material, process=process))

    assert order.pk is not None


def test_angulation_for_non_screwed_work_is_rejected(lab):
    with pytest.raises(ValidationError) as error:
        services.create_order(data=_data(lab, indication=Indication.CROWN, angulation_degrees=12))

    assert "nur bei verschraubten Arbeiten relevant" in _messages(error.value)


def test_angulation_above_28_degrees_is_rejected(lab):
    with pytest.raises(ValidationError) as error:
        services.create_order(data=_data(lab, indication=Indication.BAR, angulation_degrees=30))

    assert "bis 28° möglich" in _messages(error.value)


def test_angulation_within_range_is_accepted(lab):
    order = services.create_order(data=_data(lab, indication=Indication.BAR, angulation_degrees=28))

    assert order.angulation_degrees == 28


def test_requested_date_in_the_past_is_rejected(lab):
    yesterday = timezone.localdate() - timedelta(days=1)

    with pytest.raises(ValidationError) as error:
        services.create_order(data=_data(lab, requested_date=yesterday))

    assert "Der Wunschtermin liegt in der Vergangenheit." in _messages(error.value)
