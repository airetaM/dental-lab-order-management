"""URL-Konfiguration des Backends."""

from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("konten.urls")),
    path("api/", include("auftraege.urls")),
]
