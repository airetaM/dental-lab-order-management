"""Auswahlwerte des Auftragsmodells.

Die Werte sind ``snake_case`` und zugleich der Vertrag der API. Labels gehören
nur hierher, damit das Frontend sie nicht doppelt pflegt.
"""

from django.db import models


class Indikation(models.TextChoices):
    KRONE = "krone", "Krone"
    BRUECKE = "bruecke", "Brücke"
    TELESKOP = "teleskop", "Teleskop (Kombitechnik)"
    STEG = "steg", "Steg"
    BRUECKE_VERSCHRAUBT = "bruecke_verschraubt", "Verschraubte Brücke"
    ABUTMENT = "abutment", "Abutment"
    SCHIENE = "schiene", "Schiene"
    MODELLGUSS = "modellguss", "Modellguss"


class Material(models.TextChoices):
    ZIRKON_ML = "zirkon_ml", "Zirkon ML"
    COCR = "cocr", "CoCr (gefräst)"
    COCR_HYBRID = "cocr_hybrid", "CoCr Hybrid"
    TITAN = "titan", "Titan"
    PEEK = "peek", "PEEK"
    PMMA = "pmma", "PMMA"
    GOLD = "gold", "Gold"


class Verfahren(models.TextChoices):
    FRAESEN = "fraesen", "Fräsen"
    SLM = "slm", "SLM"
    HYBRID = "hybrid", "Hybrid (SLM + Nachfräsen)"


class Prioritaet(models.TextChoices):
    NORMAL = "normal", "Normal"
    EXPRESS = "express", "Express"


class AuftragStatus(models.TextChoices):
    EINGEGANGEN = "eingegangen", "Eingegangen"
    GEPRUEFT = "geprueft", "Geprüft"
    IN_FERTIGUNG = "in_fertigung", "In Fertigung"
    NACHARBEIT = "nacharbeit", "Nacharbeit"
    VERSANDT = "versandt", "Versandt"
    ABGESCHLOSSEN = "abgeschlossen", "Abgeschlossen"
    STORNIERT = "storniert", "Storniert"
