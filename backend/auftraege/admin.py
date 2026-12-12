"""Admin-Registrierung – nur zum Anschauen und für die Demo.

Statuswechsel und Nummernvergabe laufen später ausschließlich über den Service.
Deshalb sind Anlegen und Löschen von Aufträgen hier gesperrt und Ereignisse
nur lesbar.
"""

from django.contrib import admin

from auftraege.models import Auftrag, Labor, StatusEreignis


@admin.register(Labor)
class LaborAdmin(admin.ModelAdmin):
    list_display = ("name", "kundennummer", "ort", "aktiv")
    list_filter = ("aktiv",)
    search_fields = ("name", "kundennummer", "ort")


class StatusEreignisInline(admin.TabularInline):
    model = StatusEreignis
    extra = 0
    can_delete = False
    readonly_fields = ("von_status", "nach_status", "kommentar", "erstellt_am")

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Auftrag)
class AuftragAdmin(admin.ModelAdmin):
    list_display = (
        "auftragsnummer",
        "labor",
        "indikation",
        "verfahren",
        "status",
        "wunschtermin",
        "prioritaet",
    )
    list_filter = ("status", "verfahren", "prioritaet")
    search_fields = ("auftragsnummer", "labor__name", "zahnhilfe")
    readonly_fields = (
        "auftragsnummer",
        "status",
        "erstellt_am",
        "geaendert_am",
        "abgeschlossen_am",
    )
    inlines = [StatusEreignisInline]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(StatusEreignis)
class StatusEreignisAdmin(admin.ModelAdmin):
    list_display = ("auftrag", "von_status", "nach_status", "erstellt_am")
    list_filter = ("nach_status",)
    search_fields = ("auftrag__auftragsnummer",)
    readonly_fields = ("auftrag", "von_status", "nach_status", "kommentar", "erstellt_am")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
