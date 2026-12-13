---
name: demo-backend
description: 'Backend-Konventionen des Demo-Tools: Django 5 + Django REST Framework, PostgreSQL, Fachlogik in Services, Filter und Paginierung, pytest mit pytest-django. USE FOR: Modelle und Migrationen, Endpunkte und Serializer, Domänenregeln (Teleskop braucht Scan, Material × Verfahren, Statusübergänge), Query-Parameter, Kennzahlen-Aggregate, Seed-Daten, Logging und Fehleranalyse, pytest-Tests schreiben oder reparieren, ruff und Django-Fehler. DO NOT USE FOR: Vue-Komponenten, Store oder Vitest (demo-frontend), API-Formate frei erfinden (PLAN.md), Projektumfang (PLAN.md), Git/CI (demo-git-ci).'
argument-hint: 'Django-Modell, Endpunkt, Fachregel, Query, Seed-Daten oder pytest im Demo-Backend'
---

# Backend – Django, DRF, PostgreSQL, pytest

## Wann diese Skill verwenden

- Modell, Feld, Migration, Index, Constraint
- Endpunkt, Serializer, Filter, Paginierung
- Fachregel oder Statuswechsel
- Kennzahlen/Aggregate, Seed-Daten, Admin
- pytest-Tests, Logging, Fehleranalyse
- `ruff`- oder Django-Fehler

**Nicht** hierfür: Frontend (→ `demo-frontend`), Plan und Umfang (→ `PLAN.md`), CI (→ `demo-git-ci`).

## Stack

`backend/requirements.txt`

```
Django==5.2.*
djangorestframework==3.16.*
psycopg[binary]==3.2.*
django-cors-headers==4.*
dj-database-url==2.*
python-dotenv==1.*
```

`backend/requirements-dev.txt`

```
-r requirements.txt
pytest==8.*
pytest-django==4.*
pytest-cov==6.*
ruff==0.*
```

## settings.py – Mindestinhalt

```python
import os
from pathlib import Path
import dj_database_url
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR.parent / ".env")

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-only-nicht-produktiv")
DEBUG = os.environ.get("DJANGO_DEBUG", "true").lower() == "true"
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(",")

DATABASES = {
    "default": dj_database_url.parse(
        os.environ.get("DATABASE_URL", "postgres://laborqueue:laborqueue@localhost:5432/laborqueue"),
        conn_max_age=60,
    )
}

INSTALLED_APPS = [..., "rest_framework", "corsheaders", "orders", "accounts"]
MIDDLEWARE = ["corsheaders.middleware.CorsMiddleware", ...]
CORS_ALLOWED_ORIGINS = os.environ.get("CORS_ALLOWED_ORIGINS", "http://localhost:5173").split(",")

LANGUAGE_CODE = "de-de"
TIME_ZONE = "Europe/Berlin"
USE_TZ = True

REST_FRAMEWORK = {
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "EXCEPTION_HANDLER": "rest_framework.views.exception_handler",
}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"kurz": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {"konsole": {"class": "logging.StreamHandler", "formatter": "kurz"}},
    "loggers": {"orders": {"handlers": ["console"], "level": os.environ.get("LOG_LEVEL", "INFO")}},
}
```

## Schichten und Verantwortlichkeiten

| Datei | Darf | Darf nicht |
|---|---|---|
| `models.py` | Felder, Choices-Verweis, Constraints, Indizes, `__str__` | Fachlogik mit mehreren Schritten |
| `choices.py` | `TextChoices` für Material, Verfahren, Indikation, Priorität | Verhalten |
| `services.py` | Regeln, Statusübergänge, Nummernvergabe, Aggregationen | HTTP, Request, Response |
| `filters.py` | Query-Parameter → QuerySet | Regeln mit Fehlerfällen (→ services) |
| `serializers.py` | Form, Validierung der **Feldform**, Fehlertexte zuordnen | Statusübergänge, Nummernvergabe |
| `views.py` | Verdrahtung, Berechtigungen (`IsAuthenticated`), Antworten | Fachlogik |
| `admin.py` | Sichtbarkeit für Debug/Demo | Business-Regeln duplizieren |
| `tests/` | Verhalten gegen Service und API | Implementierungsdetails |

**Kernregel:** Jede fachliche Regel existiert **genau einmal**, in `services.py`. Serializer und Views rufen sie auf, statt sie zu wiederholen.

## Modelle

- Englische Klassennamen (`Order`, `Lab`, `StatusEvent`), deutsche `verbose_name`
- Choices als `models.TextChoices` in `choices.py`, Werte `snake_case` (API-Vertrag)
- `order_number` eindeutig, `editable=False`, Vergabe im Service
- `Meta.ordering` und `indexes` bewusst setzen (Query-Muster siehe `datenmodell.md`)
- `on_delete=PROTECT` für `Lab`, `CASCADE` für `StatusEvent`
- Status **nie** direkt im Model ändern – immer `services.change_status()`

Feldliste, Constraints und Indizes: [Datenmodell](./references/datenmodell.md).

## Services

```python
from django.db import transaction
from rest_framework.exceptions import ValidationError
from orders.choices import OrderStatus

FINAL_STATUSES = {OrderStatus.COMPLETED, OrderStatus.CANCELLED}

ALLOWED_TRANSITIONS = {
    OrderStatus.RECEIVED: {OrderStatus.CHECKED, OrderStatus.CANCELLED},
    OrderStatus.CHECKED: {OrderStatus.IN_PRODUCTION, OrderStatus.CANCELLED},
    OrderStatus.IN_PRODUCTION: {OrderStatus.REWORK, OrderStatus.CANCELLED},
    OrderStatus.REWORK: {OrderStatus.SHIPPED},
    OrderStatus.SHIPPED: {OrderStatus.COMPLETED},
    OrderStatus.COMPLETED: set(),
    OrderStatus.CANCELLED: set(),
}
```

Regeln:

1. **Regeln prüfen ohne Seiteneffekt**: `validate_order(data, order=None) -> dict[str, list[str]]`. Serializer nutzt das Ergebnis, Tests rufen es direkt.
2. **Anlegen** in `transaction.atomic()`, Nummer vergeben, Start-Ereignis schreiben.
3. **Statuswechsel** in `transaction.atomic()`, Übergang prüfen, `StatusEvent` schreiben, Logzeile erzeugen.
4. **Fehler** als `rest_framework.exceptions.ValidationError` mit deutscher Meldung und Feldbezug:
   `raise ValidationError({"stl_mouth_situation": [R2_MELDUNG]})`
   (Bewusste Kopplung an DRF: die API ist der einzige Konsument. Alternative dokumentieren, nicht umbauen.)
5. **Aggregate** (Kennzahlen) auch hier, damit die View dünn bleibt.

Regelnummern R1–R8 und Meldungen: [Datenmodell](./references/datenmodell.md#regeln).

## Serializer

Zwei Serializer, ein Kontrakt:

| Zweck | Serializer | Besonderheit |
|---|---|---|
| Lesen | `OrderListSerializer` / `OrderDetailSerializer` | `lab` verschachtelt, `*_display` als `source="get_<field>_display"`, `events` nur im Detail |
| Schreiben | `OrderCreateSerializer` | `lab` als PK-Feld, `status`/`order_number` read-only |

```python
class OrderListSerializer(serializers.ModelSerializer):
    lab = LabSummarySerializer(read_only=True)
    indication_display = serializers.CharField(source="get_indication_display", read_only=True)
    material_display = serializers.CharField(source="get_material_display", read_only=True)
    process_display = serializers.CharField(source="get_process_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    events = StatusEventSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = "__all__"
        read_only_fields = ("order_number", "status", "created_at", "updated_at", "completed_at")
```

- **Keine** eigene Fehlerhülle, keine deutsche Feldübersetzung (die UI nutzt `meta/`).
- `validate()` ruft `services.validate_order(...)` und wirft `ValidationError(errors)`.
- Labels (`*_display`) kommen aus dem Backend, damit das Frontend sie nicht doppelt pflegt.

## Views

```python
class OrderListCreateView(generics.ListCreateAPIView):
    def get_queryset(self):
        queryset = Order.objects.select_related("lab")
        return filter_orders(queryset, self.request.query_params)

    def get_serializer_class(self):
        return OrderCreateSerializer if self.request.method == "POST" else OrderListSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = services.create_order(data=dict(serializer.validated_data))
        return Response(OrderDetailSerializer(order).data, status=201)


class OrderStatusView(APIView):
    def post(self, request, order_number):
        order = get_object_or_404(
            Order.objects.select_related("lab"), order_number=order_number
        )
        order = services.change_status(
            order=order,
            target=request.data.get("status"),
            comment=request.data.get("comment", ""),
        )
        return Response(OrderDetailSerializer(order).data)
```

- `select_related("lab")` immer, `prefetch_related("events")` nur im Detail
- Listen-Antwort ohne `events` (Performance), Detail mit
- `DELETE` ist gesperrt – Aufträge werden storniert, nicht gelöscht

## Anmeldung

Django-Nutzer plus Token-Auth aus DRF. Kein Rollenmodell – jeder angemeldete Nutzer darf alles.

| Methode | Pfad | Zweck | Antwort |
|---|---|---|---|
| `POST` | `/api/auth/register/` | Konto anlegen | `201` mit `{ token, user }` |
| `POST` | `/api/auth/login/` | Anmelden | `200` mit `{ token, user }` |
| `POST` | `/api/auth/logout/` | Token löschen | `204` |
| `GET` | `/api/auth/me/` | Eigenes Konto | `200` mit `{ user }` |

```python
# settings.py
INSTALLED_APPS += ["rest_framework.authtoken"]
REST_FRAMEWORK = {
    ...
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.TokenAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
}
```

- Die vier Auth-Views bekommen `permission_classes = [AllowAny]` (Abmelden und `ich/` nicht).
- `user`-Antwort: `{ "id": 1, "username": "demo" }` – kein E-Mail-Versand, keine Bestätigungsmail.
- Passwortprüfung über `django.contrib.auth.password_validation`, Fehlermeldungen deutsch am Feld `password`.
- Doppelter Name: `400` mit `{ "username": ["Dieser Benutzername ist bereits vergeben."] }`.
- Token beim Abmelden löschen, nicht nur im Frontend vergessen.
- **Testkonto** `demo` / `demo1234` legt `seed_demo` an (idempotent, mit `--reset` neu).
- Keine Zugangsdaten im Log, kein Token in Logzeilen.

## Filter

`filters.py`: eine Funktion je Ressource, Whitelist für `ordering`, unbekannte Parameter ignorieren, ungültige Werte `400`.

```python
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from orders.choices import OrderStatus
from orders.services import FINAL_STATUSES

ALLOWED_ORDERINGS = {
    "requested_date", "-requested_date", "created_at", "-created_at", "priority"
}


def filter_orders(queryset, params):
    if raw := params.get("status"):
        values = [value for value in raw.split(",") if value]
        unknown = set(values) - set(OrderStatus.values)
        if unknown:
            raise ValidationError({"status": [f"Unbekannter Status: {', '.join(sorted(unknown))}."]})
        queryset = queryset.filter(status__in=values)
    for field in ("process", "material", "indication", "priority"):
        if value := params.get(field):
            queryset = queryset.filter(**{field: value})
    if lab := params.get("lab"):
        queryset = queryset.filter(lab_id=lab)
    if search := params.get("search"):
        queryset = queryset.filter(
            Q(order_number__icontains=search)
            | Q(dental_aid__icontains=search)
            | Q(lab__name__icontains=search)
        )
    if params.get("overdue") == "true":
        queryset = queryset.exclude(status__in=FINAL_STATUSES).filter(
            requested_date__lt=timezone.localdate()
        )
    if ordering := params.get("ordering"):
        if ordering not in ALLOWED_ORDERINGS:
            raise ValidationError({"ordering": ["Diese Sortierung ist nicht erlaubt."]})
        queryset = queryset.order_by(ordering)
    return queryset
```

## Logging für Support

Ziel: Logs auswertbar machen – eine Kernanforderung an Backend-Systeme in Fertigungsumgebungen.

- Logger `orders`, Format `zeit level name nachricht`
- Ereignisse: Anlage, Statuswechsel, abgelehnter Übergang (`warning`), Seed-Lauf
- **Keine** personenbezogenen Daten, keine vollen Request-Bodies
- Fachliche IDs (Auftragsnummer, Labor-Kundennummer) ja

```python
logger.info("status_change order=%s from=%s to=%s", order.order_number, previous, target)
logger.warning("status_change_rejected order=%s from=%s to=%s", order.order_number, order.status, target)
```

Jede Logzeile, die im Support nützlich ist, gehört zusätzlich mit Fehlerbild in `doku/prozesse.md`.

## Seed-Daten

`python manage.py seed_demo --reset`

- `--reset` löscht **nur** die Demo-Daten (Labore mit Präfix `L-10`, deren Aufträge) in einer Transaktion
- fester Zufalls-Seed, keine echten Firmennamen, keine Personen
- Statuskette je Auftrag lückenlos als Ereignisse nachbilden
- **Testkonto** `demo` / `demo1234` per `get_or_create`, Passwort nur beim Anlegen setzen (`set_password`), Token direkt mit anlegen – damit der Demo-Button im Frontend ohne Zwischenschritt funktioniert
- Ausgabe am Ende: Anzahl Labore, Aufträge, Ereignisse und der Hinweis auf das Testkonto

## Tests (pytest)

`backend/pyproject.toml`:

```toml
[tool.pytest.ini_options]
DJANGO_SETTINGS_MODULE = "config.settings"
python_files = ["test_*.py"]
addopts = "-q"
```

Struktur:

| Datei | Inhalt |
|---|---|
| `test_business_logic.py` | R1–R5: Anlage, Material × Verfahren, Angulation, Wunschtermin; R6–R8: Übergänge |
| `test_models.py` | Schema und Ereigniskette |
| `test_api.py` | Endpunkte, Felder, Fehlerformat, Filter, Paginierung, 404 |
| `test_auth.py` | Registrierung, Anmeldung, Abmeldung, eigenes Konto |
| `test_seed.py` | Seed idempotent, Statusvielfalt, Testkonto |
| `test_smoke.py` | Settings und DRF-Installation |

Beispiel:

```python
import pytest
from rest_framework.exceptions import ValidationError
from orders import services
from orders.choices import Indication, Material, Process

pytestmark = pytest.mark.django_db


def test_telescope_without_mouth_situation_is_rejected(lab):
    with pytest.raises(ValidationError) as error:
        services.create_order(data={
            "lab": lab,
            "indication": Indication.TELESCOPE,
            "material": Material.COCR_HYBRID,
            "process": Process.HYBRID,
            "stl_construction": "konstruktion.stl",
            "priority": "normal",
            "requested_date": "2099-01-01",
        })
    assert "Mundsituation" in str(error.value)


def test_forbidden_transition_is_rejected(order_factory):
    order = order_factory(status="in_production")
    with pytest.raises(ValidationError):
        services.change_status(order=order, target="completed")
    order.refresh_from_db()
    assert order.status == "in_production"
    assert order.events.count() == 1


def test_status_change_writes_event(order_factory):
    order = order_factory(status="received")
    services.change_status(order=order, target="checked", comment="Daten plausibel")
    event = order.events.last()
    assert event.from_status == "received"
    assert event.to_status == "checked"
```

Regeln für Tests:

- Ein Test = ein Verhalten, Name auf Englisch (`test_..._is_rejected`)
- Kein Test gegen Implementierungsdetails (kein `mock` auf interne Funktionen)
- API-Tests prüfen den **Vertrag**: Feldnamen, Statuscodes, Fehlertexte, Paginierung
- Zeitabhängiges über `freezegun` **nicht** nötig – `requested_date` weit in der Zukunft/Vergangenheit wählen
- Coverage-Ziel: alle Service-Zweige; keine Zahl als Selbstzweck

## Migrationen

- `makemigrations` committen, Datei nie von Hand umschreiben (außer bewusst und dokumentiert)
- Vor jedem PR: `python manage.py makemigrations --check --dry-run` (muss „No changes" sagen)
- Datenmigrationen nur, wenn nötig, mit `RunPython` und umkehrbarer Funktion

## Performance und Datenbank

- `select_related("lab")` in jeder Auftrags-Query
- `prefetch_related("events")` nur im Detail
- Kennzahlen in **einer** Query je Kennzahl, nicht pro Auftrag
- Indizes: `(status, requested_date)`, `process`, `lab` (FK ist indiziert)
- Keine Python-Schleife über alle Aufträge für Aggregate

## Fallstricke

| Fallstrick | Richtig |
|---|---|
| Status im Serializer setzen | Nur `services.change_status()` |
| Regel in Serializer **und** Service | Nur im Service |
| `DELETE` erlauben | `http_method_names` begrenzen |
| `events` in der Liste | Nur im Detail |
| N+1 bei `lab.name` | `select_related` |
| Zahlen in Python aggregieren | DB-Aggregate |
| `USE_TZ = False` | `True`, `timezone.localdate()` |
| Lokale DB über Docker Desktop | Podman: `podman machine start`, `podman compose up -d db` |
| Naive `datetime`-Vergleiche | `django.utils.timezone` |
| `ValidationError` aus `django.core` in der View | DRF-`ValidationError` im Service |
| Migrations nicht committen | Migration gehört zum Task |
| `print()` statt Logging | `logger.info(...)` mit Fach-IDs |
| Passwort im Klartext gespeichert | `set_password()` / `create_user()` |
| Passwort oder Token im Log | Nie loggen, nur Benutzername |
| `IsAuthenticated` vergessen | Default in `REST_FRAMEWORK`, Auth-Views explizit `AllowAny` |
| Token beim Abmelden nur lokal löschen | Serverseitig löschen (`Token.objects.filter(user=...).delete()`) |
| Registrierung ohne Validierung | `validate_password` von Django nutzen, Fehler am Feld `password` |
| Seed ohne `--reset` | Idempotenz über `--reset` |

## Definition of Done (Backend)

- [ ] Regel im Service, Test deckt Ablehnung **und** Erfolgsfall ab
- [ ] `pytest` grün, `ruff check .` grün
- [ ] `makemigrations --check --dry-run` ohne Änderungen
- [ ] API-Antwort enthält alle Felder, die das Frontend nutzt
- [ ] Fehlermeldungen deutsch und handlungsleitend
- [ ] Logzeile für neue fachliche Ereignisse ergänzt und in `doku/prozesse.md` beschrieben
- [ ] Seed-Daten laufen weiter (`seed_demo --reset`)
