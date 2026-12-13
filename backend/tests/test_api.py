"""API tests: list, filters, search, ordering, detail, creation,
status change, master data and metrics.

What is checked is the contract – status codes, field names, error format,
pagination – not the internal implementation.
"""

import itertools
from datetime import date, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from orders.choices import Indication, Material, OrderStatus, Priority, Process
from orders.models import Lab, Order, StatusEvent

pytestmark = pytest.mark.django_db

User = get_user_model()

ORDERS = "/api/orders/"
LABS = "/api/labs/"
METRICS = "/api/metrics/"

PASSWORD = "labor-queue-2026"


@pytest.fixture
def api():
    user = User.objects.create_user(username="api-tester", password=PASSWORD)
    token = Token.objects.create(user=user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    return client


@pytest.fixture
def lab():
    return Lab.objects.create(name="Zahntechnik Testdorf", customer_number="L-9001")


@pytest.fixture
def second_lab():
    return Lab.objects.create(name="Dentalstudio Teststadt", customer_number="L-9002", active=False)


@pytest.fixture
def order_factory(lab):
    counter = itertools.count(1)

    def _create(**overrides):
        values = {
            "order_number": f"AU-2099-{next(counter):04d}",
            "lab": lab,
            "indication": Indication.CROWN,
            "material": Material.ZIRCONIA_ML,
            "process": Process.MILLING,
            "stl_construction": "konstruktion.stl",
            "priority": Priority.NORMAL,
            "requested_date": date(2099, 1, 1),
            "status": OrderStatus.RECEIVED,
        }
        values.update(overrides)
        order = Order.objects.create(**values)
        StatusEvent.objects.create(order=order, to_status=OrderStatus.RECEIVED)
        return order

    return _create


def _payload(lab_id, **overrides):
    data = {
        "lab": lab_id,
        "indication": Indication.CROWN,
        "material": Material.ZIRCONIA_ML,
        "process": Process.MILLING,
        "stl_construction": "konstruktion.stl",
        "priority": Priority.NORMAL,
        "requested_date": "2099-01-01",
    }
    data.update(overrides)
    return data


# --- Access and pagination -------------------------------------------------


def test_list_without_token_is_rejected():
    response = APIClient().get(ORDERS)

    assert response.status_code == 401


def test_list_is_paginated_and_without_events(api, order_factory):
    order_factory()
    order_factory()

    response = api.get(ORDERS)

    assert response.status_code == 200
    assert set(response.data) == {"count", "next", "previous", "results"}
    assert response.data["count"] == 2
    assert len(response.data["results"]) == 2
    assert "events" not in response.data["results"][0]


# --- Filters, search, ordering ---------------------------------------------


def test_list_filters_by_status(api, order_factory):
    open_order = order_factory(status=OrderStatus.RECEIVED)
    order_factory(status=OrderStatus.IN_PRODUCTION)

    response = api.get(ORDERS, {"status": "received"})

    assert response.status_code == 200
    assert [row["order_number"] for row in response.data["results"]] == [open_order.order_number]


def test_list_filters_by_process_and_lab(api, order_factory, second_lab):
    milling = order_factory(process=Process.MILLING)
    order_factory(process=Process.SLM, material=Material.TITANIUM)
    order_factory(process=Process.SLM, material=Material.TITANIUM, lab=second_lab)

    by_process = api.get(ORDERS, {"process": "milling"})
    by_lab = api.get(ORDERS, {"lab": str(second_lab.id)})

    assert [row["order_number"] for row in by_process.data["results"]] == [milling.order_number]
    assert len(by_lab.data["results"]) == 1
    assert by_lab.data["results"][0]["lab"]["id"] == second_lab.id


def test_unknown_filter_value_is_rejected(api):
    response = api.get(ORDERS, {"status": "nonsense"})

    assert response.status_code == 400
    assert response.data["status"] == ["Unbekannter Status: nonsense."]


def test_search_finds_number_and_lab(api, order_factory, second_lab):
    searched = order_factory()
    order_factory(lab=second_lab)

    by_number = api.get(ORDERS, {"search": searched.order_number})
    by_lab = api.get(ORDERS, {"search": "testdorf"})

    assert [row["id"] for row in by_number.data["results"]] == [searched.id]
    assert [row["id"] for row in by_lab.data["results"]] == [searched.id]


def test_ordering_by_requested_date(api, order_factory):
    early = order_factory(requested_date=date(2099, 1, 1))
    late = order_factory(requested_date=date(2099, 6, 1))

    ascending = api.get(ORDERS, {"ordering": "requested_date"})
    descending = api.get(ORDERS, {"ordering": "-requested_date"})

    assert [row["id"] for row in ascending.data["results"]] == [early.id, late.id]
    assert [row["id"] for row in descending.data["results"]] == [late.id, early.id]


def test_disallowed_ordering_is_rejected(api):
    response = api.get(ORDERS, {"ordering": "comment"})

    assert response.status_code == 400
    assert response.data["ordering"] == ["Diese Sortierung ist nicht erlaubt."]


# --- Detail ------------------------------------------------------------------


def test_detail_returns_events_and_lab(api, order_factory, lab):
    order = order_factory()

    response = api.get(f"{ORDERS}{order.order_number}/")

    assert response.status_code == 200
    assert response.data["order_number"] == order.order_number
    assert response.data["lab"] == {
        "id": lab.id,
        "name": lab.name,
        "customer_number": lab.customer_number,
    }
    assert response.data["status_display"] == "Eingegangen"
    assert [event["to_status"] for event in response.data["events"]] == ["received"]


def test_unknown_order_is_404(api):
    response = api.get(f"{ORDERS}AU-2099-9999/")

    assert response.status_code == 404


# --- Creation -----------------------------------------------------------------


def test_creation_assigns_number_and_writes_start_event(api, lab):
    response = api.post(ORDERS, _payload(lab.id, comment="Bitte eilig prüfen."), format="json")

    assert response.status_code == 201
    assert response.data["order_number"].startswith(f"AU-{timezone.localdate().year}-")
    assert response.data["status"] == OrderStatus.RECEIVED
    assert response.data["comment"] == "Bitte eilig prüfen."
    assert [event["to_status"] for event in response.data["events"]] == ["received"]
    assert response.headers["Location"].endswith(f"/api/orders/{response.data['order_number']}/")

    order = Order.objects.get(order_number=response.data["order_number"])
    assert order.events.count() == 1


def test_creation_without_mouth_situation_is_rejected_at_the_field(api, lab):
    response = api.post(
        ORDERS,
        _payload(
            lab.id,
            indication=Indication.TELESCOPE,
            material=Material.COCR_HYBRID,
            process=Process.HYBRID,
        ),
        format="json",
    )

    assert response.status_code == 400
    assert "Mundsituation" in response.data["stl_mouth_situation"][0]
    assert Order.objects.count() == 0


def test_creation_with_unknown_lab_is_rejected_at_the_field(api):
    response = api.post(ORDERS, _payload(9999), format="json")

    assert response.status_code == 400
    assert "lab" in response.data
    assert Order.objects.count() == 0


# --- Status change -----------------------------------------------------------


def test_allowed_status_change_writes_event(api, order_factory):
    order = order_factory(status=OrderStatus.RECEIVED)

    response = api.post(
        f"{ORDERS}{order.order_number}/status/",
        {"status": "checked", "comment": "Unterlagen vollständig."},
        format="json",
    )

    assert response.status_code == 200
    assert response.data["status"] == "checked"
    assert [event["to_status"] for event in response.data["events"]] == [
        "received",
        "checked",
    ]

    order.refresh_from_db()
    assert order.status == OrderStatus.CHECKED
    assert order.events.count() == 2


def test_forbidden_status_change_is_rejected(api, order_factory):
    order = order_factory(status=OrderStatus.RECEIVED)

    response = api.post(
        f"{ORDERS}{order.order_number}/status/",
        {"status": "completed"},
        format="json",
    )

    assert response.status_code == 400
    assert response.data["status"] == [
        "Von Eingegangen ist kein Wechsel nach Abgeschlossen möglich."
    ]

    order.refresh_from_db()
    assert order.status == OrderStatus.RECEIVED
    assert order.events.count() == 1


def test_cancelling_without_reason_is_rejected_at_the_comment(api, order_factory):
    order = order_factory()

    response = api.post(
        f"{ORDERS}{order.order_number}/status/",
        {"status": "cancelled"},
        format="json",
    )

    assert response.status_code == 400
    assert response.data["comment"] == ["Bitte einen Grund für die Stornierung angeben."]
    order.refresh_from_db()
    assert order.status == OrderStatus.RECEIVED


# --- Master data --------------------------------------------------------------


def test_lab_list_and_filter_for_active(api, lab, second_lab):
    all_labs = api.get(LABS)
    active_labs = api.get(LABS, {"active": "true"})
    invalid = api.get(LABS, {"active": "maybe"})

    assert all_labs.status_code == 200
    assert all_labs.data["count"] == 2
    assert [row["customer_number"] for row in active_labs.data["results"]] == ["L-9001"]
    assert invalid.status_code == 400
    assert invalid.data["active"] == ["Erlaubt sind true oder false."]


# --- Metrics ------------------------------------------------------------------


def test_metrics_return_expected_values(api, order_factory):
    order_factory(status=OrderStatus.RECEIVED, requested_date=date(2020, 1, 1))
    order_factory(
        status=OrderStatus.CHECKED,
        requested_date=date(2099, 1, 1),
        priority=Priority.EXPRESS,
    )
    completed = order_factory(status=OrderStatus.COMPLETED)
    order_factory(status=OrderStatus.CANCELLED)

    start = timezone.now() - timedelta(days=2)
    Order.objects.filter(pk=completed.pk).update(
        created_at=start, completed_at=start + timedelta(days=2)
    )

    response = api.get(METRICS)

    assert response.status_code == 200
    assert response.data["open_total"] == 2
    assert response.data["open_by_status"] == {
        "received": 1,
        "checked": 1,
        "in_production": 0,
        "rework": 0,
        "shipped": 0,
    }
    assert response.data["express_open"] == 1
    assert response.data["express_share"] == 0.5
    assert response.data["overdue"] == 1
    assert response.data["lead_time_days"] == 2.0
