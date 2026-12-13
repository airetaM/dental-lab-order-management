"""Tests for the data model: creating objects and the status chain as events.

The status transitions themselves are checked later by the business logic
(step 4). Here we only establish that the schema can represent the chain.
"""

import datetime

import pytest

from orders.choices import Indication, Material, OrderStatus, Process
from orders.models import Lab, Order, StatusEvent

pytestmark = pytest.mark.django_db

STATUS_CHAIN = [
    OrderStatus.CHECKED,
    OrderStatus.IN_PRODUCTION,
    OrderStatus.REWORK,
    OrderStatus.SHIPPED,
    OrderStatus.COMPLETED,
]


@pytest.fixture
def lab():
    return Lab.objects.create(
        name="Zahntechnik Testdorf", customer_number="L-9999", city="Testdorf"
    )


@pytest.fixture
def order(lab):
    return Order.objects.create(
        order_number="AU-2099-0001",
        lab=lab,
        indication=Indication.TELESCOPE,
        material=Material.COCR_HYBRID,
        process=Process.HYBRID,
        stl_mouth_situation="mundsituation.stl",
        stl_construction="konstruktion.stl",
        requested_date=datetime.date(2099, 1, 1),
    )


def test_new_order_starts_with_status_received(order, lab):
    assert order.status == OrderStatus.RECEIVED
    assert order.get_status_display() == "Eingegangen"
    assert lab.orders.count() == 1
    assert str(order) == "AU-2099-0001 – Teleskop (Kombitechnik)"


def test_status_chain_is_represented_as_events(order):
    StatusEvent.objects.create(order=order, to_status=OrderStatus.RECEIVED)
    previous_status = OrderStatus.RECEIVED
    for new_status in STATUS_CHAIN:
        StatusEvent.objects.create(order=order, from_status=previous_status, to_status=new_status)
        previous_status = new_status
    order.status = previous_status
    order.save(update_fields=["status"])

    events = list(order.events.all())
    assert [event.to_status for event in events] == [
        OrderStatus.RECEIVED,
        *STATUS_CHAIN,
    ]
    assert events[0].from_status == ""
    assert events[-1].from_status == OrderStatus.SHIPPED
    assert order.status == OrderStatus.COMPLETED
