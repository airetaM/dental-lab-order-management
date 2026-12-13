"""Choice values for the order model.

The values are ``snake_case`` and also the API contract. Labels belong only
here so the frontend does not maintain them twice.
"""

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
