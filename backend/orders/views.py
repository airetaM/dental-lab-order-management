"""HTTP endpoints under ``/api/``: orders, labs, metrics.

The views only wire things up: permission, query parameters, serializers,
service. Every business decision – validation, number assignment, status
transitions, metrics – lives in ``services.py``.
"""

from django.shortcuts import get_object_or_404
from django.urls import reverse
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from orders import services
from orders.filters import filter_orders
from orders.models import Lab, Order
from orders.serializers import (
    LabSerializer,
    OrderCreateSerializer,
    OrderDetailSerializer,
    OrderListSerializer,
    StatusChangeSerializer,
)


class OrderListCreateView(generics.ListCreateAPIView):
    """``GET`` the queue (filter, search, ordering, pagination), ``POST`` an order.

    The detail view is keyed by ``order_number`` because that is the number
    printed on the order in the lab. ``id`` remains the stable key in the
    record itself.
    """

    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = Order.objects.select_related("lab")
        return filter_orders(queryset, self.request.query_params)

    def get_serializer_class(self):
        if self.request.method == "POST":
            return OrderCreateSerializer
        return OrderListSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Rules R1–R5, number assignment and the start event are handled by the service.
        order = services.create_order(data=dict(serializer.validated_data))
        headers = {"Location": reverse("orders:order-detail", args=[order.order_number])}
        return Response(
            OrderDetailSerializer(order).data,
            status=status.HTTP_201_CREATED,
            headers=headers,
        )


class OrderDetailView(generics.RetrieveAPIView):
    """One order with its complete event history."""

    permission_classes = [IsAuthenticated]
    serializer_class = OrderDetailSerializer
    lookup_field = "order_number"

    def get_queryset(self):
        return Order.objects.select_related("lab").prefetch_related("events")


class OrderStatusView(APIView):
    """``POST`` to ``/api/orders/<order_number>/status/`` changes the status.

    The body is ``{"status": "checked", "comment": "..."}``. Allowed transitions
    and required comments are checked by ``services.change_status()``.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, order_number):
        order = get_object_or_404(Order.objects.select_related("lab"), order_number=order_number)
        serializer = StatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        order = services.change_status(
            order=order,
            target=serializer.validated_data["status"],
            comment=serializer.validated_data["comment"],
        )
        return Response(OrderDetailSerializer(order).data)


class LabListView(generics.ListAPIView):
    """Master data of all labs. ``?active=true`` returns only active labs."""

    permission_classes = [IsAuthenticated]
    serializer_class = LabSerializer
    queryset = Lab.objects.all()

    def get_queryset(self):
        queryset = super().get_queryset()
        active = self.request.query_params.get("active")
        if not active:
            return queryset
        if active not in ("true", "false"):
            raise ValidationError({"active": ["Erlaubt sind true oder false."]})
        return queryset.filter(active=active == "true")


class MetricsView(APIView):
    """Queue aggregates: open orders by status, express share, overdue orders
    and average lead time."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(services.get_metrics())
