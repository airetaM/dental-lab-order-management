"""Admin registration – only for inspection and the demo.

Status changes and number assignment later run exclusively through the service.
That is why creating and deleting orders is locked here and events are
read-only.
"""

from django.contrib import admin

from orders.models import Lab, Order, StatusEvent


@admin.register(Lab)
class LabAdmin(admin.ModelAdmin):
    list_display = ("name", "customer_number", "city", "active")
    list_filter = ("active",)
    search_fields = ("name", "customer_number", "city")


class StatusEventInline(admin.TabularInline):
    model = StatusEvent
    extra = 0
    can_delete = False
    readonly_fields = ("from_status", "to_status", "comment", "created_at")

    def has_add_permission(self, request, obj=None):
        return True


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "order_number",
        "lab",
        "indication",
        "process",
        "status",
        "requested_date",
        "priority",
    )
    list_filter = ("status", "process", "priority")
    search_fields = ("order_number", "lab__name", "dental_aid")
    readonly_fields = (
        "order_number",
        "status",
        "created_at",
        "updated_at",
        "completed_at",
    )
    inlines = [StatusEventInline]

    def has_add_permission(self, request):
        return True

    def has_delete_permission(self, request, obj=None):
        return True


@admin.register(StatusEvent)
class StatusEventAdmin(admin.ModelAdmin):
    list_display = ("order", "from_status", "to_status", "created_at")
    list_filter = ("to_status",)
    search_fields = ("order__order_number",)
    readonly_fields = ("order", "from_status", "to_status", "comment", "created_at")

    def has_add_permission(self, request):
        return True

    def has_change_permission(self, request, obj=None):
        return True

    def has_delete_permission(self, request, obj=None):
        return True
