"""Pfade der Auftrags-API; eingebunden unter ``/api/``."""

from django.urls import path

from auftraege.views import (
    AuftragDetailView,
    AuftragListeAnlegenView,
    AuftragStatusView,
    KennzahlenView,
    LaborListeView,
)

app_name = "auftraege"

urlpatterns = [
    path("auftraege/", AuftragListeAnlegenView.as_view(), name="auftrag-liste"),
    path(
        "auftraege/<str:auftragsnummer>/",
        AuftragDetailView.as_view(),
        name="auftrag-detail",
    ),
    path(
        "auftraege/<str:auftragsnummer>/status/",
        AuftragStatusView.as_view(),
        name="auftrag-status",
    ),
    path("labore/", LaborListeView.as_view(), name="labor-liste"),
    path("kennzahlen/", KennzahlenView.as_view(), name="kennzahlen"),
]
