"""Order API paths; included under ``/api/``."""

from django.urls import path

from orders.views import (
    LabListView,
    MetricsView,
    OrderDetailView,
    OrderListCreateView,
    OrderStatusView,
)

app_name = "orders"

urlpatterns = [
    path("orders/", OrderListCreateView.as_view(), name="order-list"),
    path(
        "orders/<str:order_number>/",
        OrderDetailView.as_view(),
        name="order-detail",
    ),
    path(
        "orders/<str:order_number>/status/",
        OrderStatusView.as_view(),
        name="order-status",
    ),
    path("labs/", LabListView.as_view(), name="lab-list"),
    path("metrics/", MetricsView.as_view(), name="metrics"),
]
