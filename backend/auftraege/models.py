"""Datenmodell des Labor-Queue-Tools.

Hier stehen ausschließlich Felder, Constraints und Indizes. Statusübergänge,
Nummernvergabe und Validierung folgen in ``services.py``.
"""

from django.db import models
from django.db.models import Q

from auftraege.choices import AuftragStatus, Indikation, Material, Prioritaet, Verfahren


class Labor(models.Model):
    name = models.CharField("Name", max_length=120, unique=True)
    kundennummer = models.CharField("Kundennummer", max_length=12, unique=True)
    ort = models.CharField("Ort", max_length=80, blank=True)
    ansprechpartner = models.CharField("Ansprechpartner", max_length=120, blank=True)
    aktiv = models.BooleanField("Aktiv", default=True)

    class Meta:
        verbose_name = "Labor"
        verbose_name_plural = "Labore"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.kundennummer})"


class Auftrag(models.Model):
    auftragsnummer = models.CharField(
        "Auftragsnummer", max_length=14, unique=True, editable=False
    )
    labor = models.ForeignKey(
        Labor, on_delete=models.PROTECT, related_name="auftraege", verbose_name="Labor"
    )

    indikation = models.CharField("Indikation", max_length=20, choices=Indikation.choices)
    material = models.CharField("Material", max_length=24, choices=Material.choices)
    verfahren = models.CharField("Verfahren", max_length=12, choices=Verfahren.choices)

    stl_mundsituation = models.CharField("STL Mundsituation", max_length=200, blank=True)
    stl_konstruktion = models.CharField("STL Konstruktion", max_length=200)
    zahnhilfe = models.CharField("Zahnhilfe", max_length=160, blank=True)
    angulation_grad = models.PositiveSmallIntegerField("Angulation in Grad", null=True, blank=True)

    prioritaet = models.CharField(
        "Priorität", max_length=10, choices=Prioritaet.choices, default=Prioritaet.NORMAL
    )
    wunschtermin = models.DateField("Wunschtermin")
    status = models.CharField(
        "Status", max_length=20, choices=AuftragStatus.choices, default=AuftragStatus.EINGEGANGEN
    )
    kommentar = models.TextField("Kommentar", blank=True, max_length=500)

    erstellt_am = models.DateTimeField("Erstellt am", auto_now_add=True)
    geaendert_am = models.DateTimeField("Geändert am", auto_now=True)
    abgeschlossen_am = models.DateTimeField("Abgeschlossen am", null=True, blank=True)

    class Meta:
        verbose_name = "Auftrag"
        verbose_name_plural = "Aufträge"
        ordering = ["wunschtermin", "auftragsnummer"]
        indexes = [
            models.Index(fields=["status", "wunschtermin"], name="auftrag_status_termin_idx"),
            models.Index(fields=["verfahren"], name="auftrag_verfahren_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(angulation_grad__isnull=True)
                | Q(angulation_grad__gte=0, angulation_grad__lte=28),
                name="angulation_zwischen_0_und_28",
            ),
        ]

    def __str__(self):
        return f"{self.auftragsnummer} – {self.get_indikation_display()}"


class StatusEreignis(models.Model):
    auftrag = models.ForeignKey(
        Auftrag, on_delete=models.CASCADE, related_name="ereignisse", verbose_name="Auftrag"
    )
    von_status = models.CharField(
        "Von Status", max_length=20, choices=AuftragStatus.choices, blank=True
    )
    nach_status = models.CharField("Nach Status", max_length=20, choices=AuftragStatus.choices)
    kommentar = models.CharField("Kommentar", max_length=200, blank=True)
    erstellt_am = models.DateTimeField("Erstellt am", auto_now_add=True)

    class Meta:
        verbose_name = "Statusereignis"
        verbose_name_plural = "Statusereignisse"
        ordering = ["erstellt_am", "id"]

    def __str__(self):
        return f"{self.auftrag.auftragsnummer}: {self.von_status or '–'} → {self.nach_status}"
