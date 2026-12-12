"""URL-Konfiguration des Backends. Endpunkte folgen in späteren Schritten."""

from django.contrib import admin
from django.urls import path

urlpatterns = [
    path("admin/", admin.site.urls),
]
