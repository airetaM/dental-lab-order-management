"""Pfade der Auth-Endpunkte; eingebunden unter ``/api/auth/``."""

from django.urls import path

from konten.views import LoginView, LogoutView, MeView, RegisterView

app_name = "konten"

urlpatterns = [
    path("registrieren/", RegisterView.as_view(), name="registrieren"),
    path("anmelden/", LoginView.as_view(), name="anmelden"),
    path("abmelden/", LogoutView.as_view(), name="abmelden"),
    path("ich/", MeView.as_view(), name="ich"),
]
