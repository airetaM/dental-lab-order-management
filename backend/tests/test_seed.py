"""Tests for the seed command: idempotent, status variety and test account."""

from datetime import timedelta
from io import StringIO

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.utils import timezone
from rest_framework.authtoken.models import Token

from orders.choices import OrderStatus
from orders.models import Lab, Order, StatusEvent

pytestmark = pytest.mark.django_db

User = get_user_model()

CUSTOMER_NUMBER_PREFIX = "L-10"


def seed(*args):
    """Run the command and swallow its output."""
    call_command("seed_demo", *args, stdout=StringIO())


def test_seed_creates_labs_orders_and_test_account():
    seed()

    assert Lab.objects.filter(customer_number__startswith=CUSTOMER_NUMBER_PREFIX).count() == 3
    assert Order.objects.count() == 12

    user = User.objects.get(username="demo")
    assert user.check_password("demo1234")
    assert Token.objects.filter(user=user).count() == 1


def test_test_account_may_enter_admin_area():
    seed()

    user = User.objects.get(username="demo")
    assert user.is_active
    assert user.is_staff
    assert user.is_superuser


def test_second_run_duplicates_nothing():
    seed()
    labs = Lab.objects.count()
    orders = Order.objects.count()
    events = StatusEvent.objects.count()

    seed()

    assert Lab.objects.count() == labs
    assert Order.objects.count() == orders
    assert StatusEvent.objects.count() == events
    assert User.objects.filter(username="demo").count() == 1
    assert Token.objects.filter(user__username="demo").count() == 1


def test_reset_recreates_demo_data_without_duplicates():
    seed()
    orders = Order.objects.count()
    events = StatusEvent.objects.count()

    seed("--reset")

    assert Lab.objects.count() == 3
    assert Order.objects.count() == orders
    assert StatusEvent.objects.count() == events
    assert User.objects.filter(username="demo").count() == 1


def test_seed_distributes_orders_across_all_statuses():
    seed()

    statuses = set(Order.objects.values_list("status", flat=True))
    assert statuses == set(OrderStatus.values)
    assert Order.objects.filter(status=OrderStatus.CANCELLED).exists()
    assert Order.objects.filter(status=OrderStatus.COMPLETED).exists()


def test_completed_order_has_the_full_event_chain():
    seed()

    order = Order.objects.filter(status=OrderStatus.COMPLETED).first()
    assert order is not None
    chain = list(order.events.values_list("to_status", flat=True))

    assert chain == [
        OrderStatus.RECEIVED,
        OrderStatus.CHECKED,
        OrderStatus.IN_PRODUCTION,
        OrderStatus.REWORK,
        OrderStatus.SHIPPED,
        OrderStatus.COMPLETED,
    ]


def test_seed_creates_overdue_orders_and_future_dates():
    seed()
    today = timezone.localdate()

    open_orders = Order.objects.exclude(status__in=[OrderStatus.COMPLETED, OrderStatus.CANCELLED])
    assert open_orders.filter(requested_date__lt=today).exists()
    assert open_orders.filter(requested_date__gte=today).exists()


def test_seed_resets_the_password_of_an_existing_account():
    User.objects.create_user(username="demo", password="altes-passwort")

    seed()

    user = User.objects.get(username="demo")
    assert user.check_password("demo1234")
    assert not user.check_password("altes-passwort")
    assert User.objects.filter(username="demo").count() == 1


def test_seed_recognizes_existing_demo_data_by_prefix():
    Lab.objects.create(name="Labor Nordlicht", customer_number="L-1001")

    seed()

    # Only the single existing demo lab remains; nothing is added.
    assert Lab.objects.count() == 1
    assert Order.objects.count() == 0
    assert User.objects.filter(username="demo").exists()


def test_reset_leaves_foreign_data_untouched():
    foreign_lab = Lab.objects.create(name="Labor Ohne Demo", customer_number="L-2001")
    Order.objects.create(
        order_number="AU-2099-0001",
        lab=foreign_lab,
        indication="crown",
        material="zirconia_ml",
        process="milling",
        stl_construction="konstruktion.stl",
        requested_date=timezone.localdate() + timedelta(days=3),
    )
    seed()

    seed("--reset")

    assert Lab.objects.filter(customer_number="L-2001").exists()
    assert Order.objects.filter(order_number="AU-2099-0001").exists()
    assert Lab.objects.filter(customer_number__startswith=CUSTOMER_NUMBER_PREFIX).count() == 3
