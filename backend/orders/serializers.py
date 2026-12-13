"""Serializers for orders, status events and labs.

Three shapes, one contract:

- ``OrderListSerializer`` – a queue row, without events
- ``OrderDetailSerializer`` – one order with its event history
- ``OrderCreateSerializer`` – input for creation, ``lab`` as ID

The field names are the model names and therefore English (``order_number``,
``requested_date``, ``status``). Labels additionally come from the backend as
``*_display`` fields so the frontend does not maintain them twice.

Business rules live exclusively in ``services.py``. The write serializer
therefore only checks the field shape; ``services.create_order()`` checks R1–R5
and reports field errors in the same format.
"""

from rest_framework import serializers

from orders.models import Lab, Order, StatusEvent


class LabSerializer(serializers.ModelSerializer):
    """Lab master data."""

    class Meta:
        model = Lab
        fields = ("id", "name", "customer_number", "city", "contact_person", "active")


class LabSummarySerializer(serializers.ModelSerializer):
    """Lab as included in an order. Only what the queue shows."""

    class Meta:
        model = Lab
        fields = ("id", "name", "customer_number")
        read_only_fields = fields


class StatusEventSerializer(serializers.ModelSerializer):
    """An entry in the history. Events are read-only."""

    from_status_display = serializers.CharField(source="get_from_status_display", read_only=True)
    to_status_display = serializers.CharField(source="get_to_status_display", read_only=True)

    class Meta:
        model = StatusEvent
        fields = (
            "id",
            "from_status",
            "from_status_display",
            "to_status",
            "to_status_display",
            "comment",
            "created_at",
        )
        read_only_fields = fields


class OrderListSerializer(serializers.ModelSerializer):
    """An order as a queue row. Deliberately without events."""

    lab = LabSummarySerializer(read_only=True)
    indication_display = serializers.CharField(source="get_indication_display", read_only=True)
    material_display = serializers.CharField(source="get_material_display", read_only=True)
    process_display = serializers.CharField(source="get_process_display", read_only=True)
    priority_display = serializers.CharField(source="get_priority_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "lab",
            "indication",
            "indication_display",
            "material",
            "material_display",
            "process",
            "process_display",
            "stl_mouth_situation",
            "stl_construction",
            "dental_aid",
            "angulation_degrees",
            "priority",
            "priority_display",
            "requested_date",
            "status",
            "status_display",
            "comment",
            "created_at",
            "updated_at",
            "completed_at",
        )
        read_only_fields = fields


class OrderDetailSerializer(OrderListSerializer):
    """An order with its complete event history."""

    events = StatusEventSerializer(many=True, read_only=True)

    class Meta(OrderListSerializer.Meta):
        fields = (*OrderListSerializer.Meta.fields, "events")
        read_only_fields = fields


class OrderCreateSerializer(serializers.ModelSerializer):
    """Input for a new order.

    ``order_number`` and ``status`` are deliberately absent: the service sets
    both. Saving does not happen via ``save()`` but via
    ``services.create_order(data=serializer.validated_data)``.
    """

    class Meta:
        model = Order
        fields = (
            "lab",
            "indication",
            "material",
            "process",
            "stl_mouth_situation",
            "stl_construction",
            "dental_aid",
            "angulation_degrees",
            "priority",
            "requested_date",
            "comment",
        )


class StatusChangeSerializer(serializers.Serializer):
    """Input for a status change. The service checks the transition rules.

    ``status`` is deliberately a free text field: this way the message for an
    unknown status also comes from ``services.change_status()``.
    """

    status = serializers.CharField()
    comment = serializers.CharField(required=False, allow_blank=True, default="")
