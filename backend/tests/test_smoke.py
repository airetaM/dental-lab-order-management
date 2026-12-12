"""Smoke-Test: Die Django-Einstellungen laden und DRF ist eingebunden."""

from django.conf import settings


def test_settings_laden_und_rest_framework_ist_eingebunden():
    assert "rest_framework" in settings.INSTALLED_APPS
    assert settings.USE_TZ is True


def test_datenbank_zeigt_auf_postgresql():
    assert settings.DATABASES["default"]["ENGINE"] == "django.db.backends.postgresql"
