"""Data model for the Labor-Queue tool.

This module contains only fields, constraints and indexes. Status transitions,
number assignment and validation live in ``services.py``.
"""

from django.db import models
from django.db.models import Q

from orders.choices import Indication, Material, OrderStatus, Priority, Process


class Lab(models.Model):
    name = models.CharField("Name", max_length=120, unique=True)
    customer_number = models.CharField("Kundennummer", max_length=12, unique=True)
    city = models.CharField("Ort", max_length=80, blank=True)
    contact_person = models.CharField("Ansprechpartner", max_length=120, blank=True)
    active = models.BooleanField("Aktiv", default=True)

    class Meta:
        verbose_name = "Labor"
        verbose_name_plural = "Labore"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.customer_number})"


class Order(models.Model):
    order_number = models.CharField("Auftragsnummer", max_length=14, unique=True, editable=False)
    lab = models.ForeignKey(
        Lab, on_delete=models.PROTECT, related_name="orders", verbose_name="Labor"
    )

    indication = models.CharField("Indikation", max_length=20, choices=Indication.choices)
    material = models.CharField("Material", max_length=24, choices=Material.choices)
    process = models.CharField("Verfahren", max_length=12, choices=Process.choices)

    stl_mouth_situation = models.CharField("STL Mundsituation", max_length=200, blank=True)
    stl_construction = models.CharField("STL Konstruktion", max_length=200)
    dental_aid = models.CharField("Zahnhilfe", max_length=160, blank=True)
    angulation_degrees = models.PositiveSmallIntegerField(
        "Angulation in Grad", null=True, blank=True
    )

    priority = models.CharField(
        "Priorität", max_length=10, choices=Priority.choices, default=Priority.NORMAL
    )
    requested_date = models.DateField("Wunschtermin")
    status = models.CharField(
        "Status", max_length=20, choices=OrderStatus.choices, default=OrderStatus.RECEIVED
    )
    comment = models.TextField("Kommentar", blank=True, max_length=500)

    created_at = models.DateTimeField("Erstellt am", auto_now_add=True)
    updated_at = models.DateTimeField("Geändert am", auto_now=True)
    completed_at = models.DateTimeField("Abgeschlossen am", null=True, blank=True)

    class Meta:
        verbose_name = "Auftrag"
        verbose_name_plural = "Aufträge"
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


class StatusEvent(models.Model):
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="events", verbose_name="Auftrag"
    )
    from_status = models.CharField(
        "Von Status", max_length=20, choices=OrderStatus.choices, blank=True
    )
    to_status = models.CharField("Nach Status", max_length=20, choices=OrderStatus.choices)
    comment = models.CharField("Kommentar", max_length=200, blank=True)
    created_at = models.DateTimeField("Erstellt am", auto_now_add=True)

    class Meta:
        verbose_name = "Statusereignis"
        verbose_name_plural = "Statusereignisse"
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.order.order_number}: {self.from_status or '–'} → {self.to_status}"
