"""Smoke test: Django settings load and DRF is installed."""

from django.conf import settings


def test_settings_load_and_rest_framework_is_installed():
    assert "rest_framework" in settings.INSTALLED_APPS
    assert settings.USE_TZ is True


def test_database_points_to_postgresql():
    assert settings.DATABASES["default"]["ENGINE"] == "django.db.backends.postgresql"
