"""Management command ``seed_demo``: create demo data for the presentation.

The command creates three fictional labs, twelve orders across all statuses and
the test account ``demo``. Order numbers, status rules and events come from
``orders.services`` – the seed therefore produces the same data as the API and
does not maintain a second copy of the business logic.

Idempotent: without ``--reset`` the command checks whether demo labs (customer
number ``L-10…``) exist and then changes nothing. ``--reset`` deletes exactly
this demo data and creates it again.
"""

from __future__ import annotations

import logging
from collections import Counter
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from rest_framework.authtoken.models import Token

from orders import services
from orders.choices import Indication, Material, OrderStatus, Priority, Process
from orders.models import Lab, Order

logger = logging.getLogger("orders")

CUSTOMER_NUMBER_PREFIX = "L-10"
DEMO_USERNAME = "demo"
DEMO_PASSWORD = "demo1234"

LABS = [
    {
        "customer_number": "L-1001",
        "name": "Labor Nordlicht",
        "city": "Kiel",
        "contact_person": "Frau Ahlers",
    },
    {
        "customer_number": "L-1002",
        "name": "Labor Rheinaue",
        "city": "Bonn",
        "contact_person": "Herr Petersen",
    },
    {
        "customer_number": "L-1003",
        "name": "Labor Alpenblick",
        "city": "Rosenheim",
        "contact_person": "Frau Sommer",
    },
]

# Recreate the status chain of each order as a complete event history.
up_to_checked = [(OrderStatus.CHECKED, "Unterlagen und STL vollständig.")]
up_to_in_production = [
    *up_to_checked,
    (OrderStatus.IN_PRODUCTION, "In die Fertigung übergeben."),
]
up_to_rework = [
    *up_to_in_production,
    (OrderStatus.REWORK, "Randschluss muss nachgearbeitet werden."),
]
up_to_shipped = [*up_to_rework, (OrderStatus.SHIPPED, "Fertiggestellt und versandt.")]
up_to_completed = [
    *up_to_shipped,
    (OrderStatus.COMPLETED, "Rückmeldung des Labors liegt vor."),
]

# ``days`` is the distance of the requested date from today: negative means overdue.
DEMO_ORDERS = [
    {
        "lab": "L-1001",
        "indication": Indication.CROWN,
        "material": Material.ZIRCONIA_ML,
        "process": Process.MILLING,
        "dental_aid": "Krone 16",
        "days": 7,
        "priority": Priority.NORMAL,
        "steps": [],
    },
    {
        "lab": "L-1002",
        "indication": Indication.BRIDGE,
        "material": Material.COCR,
        "process": Process.SLM,
        "dental_aid": "Brücke 24–26",
        "days": 3,
        "priority": Priority.EXPRESS,
        "steps": [],
    },
    {
        "lab": "L-1003",
        "indication": Indication.CAST_FRAMEWORK,
        "material": Material.COCR,
        "process": Process.MILLING,
        "dental_aid": "Modellguss Oberkiefer",
        "days": -2,
        "priority": Priority.NORMAL,
        "steps": [],
    },
    {
        "lab": "L-1001",
        "indication": Indication.TELESCOPE,
        "material": Material.COCR_HYBRID,
        "process": Process.HYBRID,
        "stl_mouth_situation": "mundsituation-43-44.stl",
        "dental_aid": "Teleskop 43/44",
        "days": 10,
        "priority": Priority.NORMAL,
        "steps": up_to_checked,
    },
    {
        "lab": "L-1002",
        "indication": Indication.BAR,
        "material": Material.TITANIUM,
        "process": Process.MILLING,
        "angulation_degrees": 20,
        "dental_aid": "Steg Unterkiefer",
        "days": -5,
        "priority": Priority.NORMAL,
        "steps": up_to_checked,
    },
    {
        "lab": "L-1003",
        "indication": Indication.ABUTMENT,
        "material": Material.TITANIUM,
        "process": Process.SLM,
        "angulation_degrees": 15,
        "dental_aid": "Abutment 11",
        "days": 14,
        "priority": Priority.EXPRESS,
        "steps": up_to_in_production,
    },
    {
        "lab": "L-1001",
        "indication": Indication.SPLINT,
        "material": Material.PMMA,
        "process": Process.MILLING,
        "dental_aid": "Schiene Unterkiefer",
        "days": 5,
        "priority": Priority.NORMAL,
        "steps": up_to_in_production,
    },
    {
        "lab": "L-1002",
        "indication": Indication.SCREWED_BRIDGE,
        "material": Material.TITANIUM,
        "process": Process.MILLING,
        "angulation_degrees": 25,
        "dental_aid": "Verschraubte Brücke 14–16",
        "days": 2,
        "priority": Priority.EXPRESS,
        "steps": up_to_rework,
    },
    {
        "lab": "L-1003",
        "indication": Indication.CROWN,
        "material": Material.GOLD,
        "process": Process.MILLING,
        "dental_aid": "Krone 36",
        "days": 4,
        "priority": Priority.NORMAL,
        "steps": up_to_shipped,
    },
    {
        "lab": "L-1001",
        "indication": Indication.BRIDGE,
        "material": Material.ZIRCONIA_ML,
        "process": Process.MILLING,
        "dental_aid": "Brücke 12–14",
        "days": 21,
        "priority": Priority.NORMAL,
        "steps": up_to_completed,
    },
    {
        "lab": "L-1002",
        "indication": Indication.ABUTMENT,
        "material": Material.PEEK,
        "process": Process.MILLING,
        "angulation_degrees": 10,
        "dental_aid": "Abutment 21",
        "days": 14,
        "priority": Priority.NORMAL,
        "steps": up_to_completed,
    },
    {
        "lab": "L-1003",
        "indication": Indication.TELESCOPE,
        "material": Material.COCR_HYBRID,
        "process": Process.HYBRID,
        "stl_mouth_situation": "mundsituation-33-34.stl",
        "dental_aid": "Teleskop 33/34",
        "days": 30,
        "priority": Priority.NORMAL,
        "steps": [(OrderStatus.CANCELLED, "Labor hat den Auftrag zurückgezogen.")],
    },
]


def _demo_labs():
    return Lab.objects.filter(customer_number__startswith=CUSTOMER_NUMBER_PREFIX)


def _delete_demo_data() -> tuple[int, int]:
    """Delete only the demo data (``L-10…`` including orders and events)."""
    labs = _demo_labs()
    orders = Order.objects.filter(lab__in=labs)
    order_count = orders.count()
    # Events go with CASCADE; labs are protected via PROTECT and only become
    # deletable after their orders.
    orders.delete()
    lab_count = labs.count()
    labs.delete()
    return lab_count, order_count


def _create_labs() -> dict[str, Lab]:
    labs = {}
    for entry in LABS:
        lab, _ = Lab.objects.get_or_create(
            customer_number=entry["customer_number"],
            defaults={
                "name": entry["name"],
                "city": entry["city"],
                "contact_person": entry["contact_person"],
            },
        )
        labs[lab.customer_number] = lab
    return labs


def _creation_date(requested_date: date, today: date) -> date:
    """Replacement date for creation because R5 rejects past requested dates."""
    return requested_date if requested_date >= today else today + timedelta(days=30)


def _create_orders(labs: dict[str, Lab]) -> list[Order]:
    today = timezone.localdate()
    orders = []
    for entry in DEMO_ORDERS:
        requested_date = today + timedelta(days=entry["days"])
        data = {
            "lab": labs[entry["lab"]],
            "indication": entry["indication"],
            "material": entry["material"],
            "process": entry["process"],
            "stl_mouth_situation": entry.get("stl_mouth_situation", ""),
            "stl_construction": f"konstruktion-{entry['lab']}.stl",
            "dental_aid": entry["dental_aid"],
            "angulation_degrees": entry.get("angulation_degrees"),
            "priority": entry["priority"],
            "requested_date": _creation_date(requested_date, today),
        }
        order = services.create_order(data=data)

        for target, comment in entry["steps"]:
            order = services.change_status(order=order, target=target, comment=comment)

        # Time travel: R5 rejects past requested dates at creation, but the demo
        # needs overdue orders. Therefore the date is set via QuerySet only after
        # successful creation.
        if requested_date < today:
            Order.objects.filter(pk=order.pk).update(requested_date=requested_date)
            order.requested_date = requested_date

        orders.append(order)
    return orders


def _create_account():
    """Create the test account idempotently and set password and admin rights.

    ``is_staff`` is the condition for login at ``/admin/`` (see
    ``AdminSite.has_permission``), ``is_superuser`` lifts all permission checks
    there. Both flags belong firmly to the demo account so the admin view is
    reachable without ``createsuperuser``.
    """
    User = get_user_model()
    user, created = User.objects.get_or_create(username=DEMO_USERNAME)
    user.set_password(DEMO_PASSWORD)
    user.is_staff = True
    user.is_superuser = True
    user.save(update_fields=["password", "is_staff", "is_superuser"])
    Token.objects.get_or_create(user=user)
    return user, created


class Command(BaseCommand):
    help = (
        "Creates demo labs, demo orders across all statuses and the test account "
        f"{DEMO_USERNAME} / {DEMO_PASSWORD}."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete existing demo data (labs L-10…) and create it again.",
        )

    def handle(self, *args, **options):
        if options["reset"]:
            lab_count, order_count = _delete_demo_data()
            self.stdout.write(f"Demo-Daten entfernt: {lab_count} Labore, {order_count} Aufträge.")
        elif _demo_labs().exists():
            # Ensure the account anyway: the demo button in the frontend must work
            # regardless of the state of the seed data.
            _create_account()
            existing = Order.objects.filter(lab__in=_demo_labs()).count()
            self.stdout.write(
                self.style.WARNING(
                    "Demo-Daten sind bereits vorhanden "
                    f"({_demo_labs().count()} Labore, {existing} Aufträge) – "
                    "nichts geändert. Mit --reset neu anlegen."
                )
            )
            self._print_account()
            return

        with transaction.atomic():
            labs = _create_labs()
            orders = _create_orders(labs)
            _, account_created = _create_account()

        distribution = Counter(order.status for order in orders)
        summary = ", ".join(
            f"{OrderStatus(status).label}: {distribution[status]}"
            for status in OrderStatus.values
            if status in distribution
        )
        events = sum(order.events.count() for order in orders)

        logger.info(
            "seed_demo created labs=%d orders=%d events=%d account_created=%s",
            len(labs),
            len(orders),
            events,
            account_created,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo-Daten angelegt: {len(labs)} Labore, {len(orders)} Aufträge, "
                f"{events} Ereignisse."
            )
        )
        self.stdout.write(f"Statusverteilung: {summary}")
        self._print_account()

    def _print_account(self):
        self.stdout.write(
            f"Testkonto: {DEMO_USERNAME} / {DEMO_PASSWORD} (Token vorhanden, Zugang zu /admin/)"
        )
