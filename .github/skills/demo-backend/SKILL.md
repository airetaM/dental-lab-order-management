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

INSTALLED_APPS = [..., "rest_framework", "corsheaders", "auftraege"]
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
    "loggers": {"auftraege": {"handlers": ["konsole"], "level": os.environ.get("LOG_LEVEL", "INFO")}},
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

- Deutsche Domänennamen (`Auftrag`, `Labor`, `StatusEreignis`), `verbose_name` gesetzt
- Choices als `models.TextChoices` in `choices.py`, Werte `snake_case` (API-Vertrag)
- `auftragsnummer` eindeutig, `editable=False`, Vergabe im Service
- `Meta.ordering` und `indexes` bewusst setzen (Query-Muster siehe `datenmodell.md`)
- `on_delete=PROTECT` für `Labor`, `CASCADE` für `StatusEreignis`
- Status **nie** direkt im Model ändern – immer `services.wechsle_status()`

Feldliste, Constraints und Indizes: [Datenmodell](./references/datenmodell.md).

## Services

```python
from django.db import transaction
from rest_framework.exceptions import ValidationError
from auftraege.choices import AuftragStatus

ENDZUSTAENDE = {AuftragStatus.ABGESCHLOSSEN, AuftragStatus.STORNIERT}

UEBERGAENGE = {
    AuftragStatus.EINGEGANGEN: {AuftragStatus.GEPRUEFT, AuftragStatus.STORNIERT},
    AuftragStatus.GEPRUEFT: {AuftragStatus.IN_FERTIGUNG, AuftragStatus.STORNIERT},
    AuftragStatus.IN_FERTIGUNG: {AuftragStatus.NACHARBEIT, AuftragStatus.STORNIERT},
    AuftragStatus.NACHARBEIT: {AuftragStatus.VERSANDT},
    AuftragStatus.VERSANDT: {AuftragStatus.ABGESCHLOSSEN},
    AuftragStatus.ABGESCHLOSSEN: set(),
    AuftragStatus.STORNIERT: set(),
}
```

Regeln:

1. **Regeln prüfen ohne Seiteneffekt**: `pruefe_auftrag(daten, auftrag=None) -> dict[str, list[str]]`. Serializer nutzt das Ergebnis, Tests rufen es direkt.
2. **Anlegen** in `transaction.atomic()`, Nummer vergeben, Start-Ereignis schreiben.
3. **Statuswechsel** in `transaction.atomic()`, Übergang prüfen, `StatusEreignis` schreiben, Logzeile erzeugen.
4. **Fehler** als `rest_framework.exceptions.ValidationError` mit deutscher Meldung und Feldbezug:
   `raise ValidationError({"stl_mundsituation": [R2_MELDUNG]})`
   (Bewusste Kopplung an DRF: die API ist der einzige Konsument. Alternative dokumentieren, nicht umbauen.)
5. **Aggregate** (Kennzahlen) auch hier, damit die View dünn bleibt.

Regelnummern R1–R8 und Meldungen: [Datenmodell](./references/datenmodell.md#regeln).

## Serializer

Zwei Serializer, ein Kontrakt:

| Zweck | Serializer | Besonderheit |
|---|---|---|
| Lesen | `AuftragLesenSerializer` | `labor` verschachtelt, `*_anzeige` als `source="get_<feld>_display"`, `ereignisse` nur im Detail |
| Schreiben | `AuftragSchreibenSerializer` | `labor` als PK-Feld, `status`/`auftragsnummer` read-only |

```python
class AuftragLesenSerializer(serializers.ModelSerializer):
    labor = LaborKurzSerializer(read_only=True)
    indikation_anzeige = serializers.CharField(source="get_indikation_display", read_only=True)
    material_anzeige = serializers.CharField(source="get_material_display", read_only=True)
    verfahren_anzeige = serializers.CharField(source="get_verfahren_display", read_only=True)
    status_anzeige = serializers.CharField(source="get_status_display", read_only=True)
    ereignisse = StatusEreignisSerializer(many=True, read_only=True)

    class Meta:
        model = Auftrag
        fields = "__all__"
        read_only_fields = ("auftragsnummer", "status", "erstellt_am", "geaendert_am", "abgeschlossen_am")
```

- **Keine** eigene Fehlerhülle, keine deutsche Feldübersetzung (die UI nutzt `meta/`).
- `validate()` ruft `services.pruefe_auftrag(...)` und wirft `ValidationError(fehler)`.
- Labels (`*_anzeige`) kommen aus dem Backend, damit das Frontend sie nicht doppelt pflegt.

## Views

```python
class AuftragViewSet(viewsets.ModelViewSet):
    lookup_field = "auftragsnummer"
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        qs = Auftrag.objects.select_related("labor").prefetch_related("ereignisse")
        if self.action != "list":
            return qs
        return filtere_auftraege(qs, self.request.query_params)

    def get_serializer_class(self):
        return AuftragSchreibenSerializer if self.request.method == "POST" else AuftragLesenSerializer

    def create(self, request, *args, **kwargs):
        eingabe = self.get_serializer(data=request.data)
        eingabe.is_valid(raise_exception=True)
        auftrag = services.lege_auftrag_an(daten=eingabe.validated_data)
        return Response(AuftragLesenSerializer(auftrag).data, status=201)

    @action(detail=True, methods=["post"])
    def status(self, request, auftragsnummer=None):
        auftrag = self.get_object()
        auftrag = services.wechsle_status(
            auftrag=auftrag,
            ziel=request.data.get("status"),
            kommentar=request.data.get("kommentar", ""),
        )
        return Response(AuftragLesenSerializer(auftrag).data)
```

- `select_related("labor")` immer, `prefetch_related("ereignisse")` nur im Detail
- Listen-Antwort ohne `ereignisse` (Performance), Detail mit
- `DELETE` ist gesperrt – Aufträge werden storniert, nicht gelöscht

## Anmeldung

Django-Nutzer plus Token-Auth aus DRF. Kein Rollenmodell – jeder angemeldete Nutzer darf alles.

| Methode | Pfad | Zweck | Antwort |
|---|---|---|---|
| `POST` | `/api/auth/registrieren/` | Konto anlegen | `201` mit `{ token, benutzer }` |
| `POST` | `/api/auth/anmelden/` | Anmelden | `200` mit `{ token, benutzer }` |
| `POST` | `/api/auth/abmelden/` | Token löschen | `204` |
| `GET` | `/api/auth/ich/` | Eigenes Konto | `200` mit `{ benutzer }` |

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
- `benutzer`-Antwort: `{ "id": 1, "benutzername": "demo" }` – kein E-Mail-Versand, keine Bestätigungsmail.
- Passwortprüfung über `django.contrib.auth.password_validation`, Fehlermeldungen deutsch am Feld `passwort`.
- Doppelter Name: `400` mit `{ "benutzername": ["Dieser Benutzername ist bereits vergeben."] }`.
- Token beim Abmelden löschen, nicht nur im Frontend vergessen.
- **Testkonto** `demo` / `demo1234` legt `seed_demo` an (idempotent, mit `--reset` neu).
- Keine Zugangsdaten im Log, kein Token in Logzeilen.

## Filter

`filters.py`: eine Funktion je Ressource, Whitelist für `ordering`, unbekannte Parameter ignorieren, ungültige Werte `400`.

```python
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from auftraege.choices import AuftragStatus
from auftraege.services import ENDZUSTAENDE

ERLAUBTE_ORDERINGS = {"wunschtermin", "-wunschtermin", "erstellt_am", "-erstellt_am", "prioritaet"}

def filtere_auftraege(qs, params):
    if roh := params.get("status"):
        werte = [w for w in roh.split(",") if w]
        unbekannt = set(werte) - set(AuftragStatus.values)
        if unbekannt:
            raise ValidationError({"status": [f"Unbekannter Status: {', '.join(sorted(unbekannt))}."]})
        qs = qs.filter(status__in=werte)
    for feld in ("verfahren", "material", "indikation", "prioritaet"):
        if wert := params.get(feld):
            qs = qs.filter(**{feld: wert})
    if labor := params.get("labor"):
        qs = qs.filter(labor_id=labor)
    if suche := params.get("suche"):
        qs = qs.filter(
            Q(auftragsnummer__icontains=suche) | Q(zahnhilfe__icontains=suche) | Q(labor__name__icontains=suche)
        )
    if params.get("ueberfaellig") == "true":
        qs = qs.exclude(status__in=ENDZUSTAENDE).filter(wunschtermin__lt=timezone.localdate())
    if ordering := params.get("ordering"):
        if ordering not in ERLAUBTE_ORDERINGS:
            raise ValidationError({"ordering": ["Diese Sortierung ist nicht erlaubt."]})
        qs = qs.order_by(ordering)
    return qs
```

## Logging für Support

Ziel: Logs auswertbar machen – eine Kernanforderung an Backend-Systeme in Fertigungsumgebungen.

- Logger `auftraege`, Format `zeit level name nachricht`
- Ereignisse: Anlage, Statuswechsel, abgelehnter Übergang (`warning`), Seed-Lauf
- **Keine** personenbezogenen Daten, keine vollen Request-Bodies
- Fachliche IDs (Auftragsnummer, Labor-Kundennummer) ja

```python
logger.info("status_wechsel auftrag=%s von=%s nach=%s", auftrag.auftragsnummer, alt, neu)
logger.warning("status_wechsel_abgelehnt auftrag=%s von=%s nach=%s", auftrag.auftragsnummer, auftrag.status, ziel)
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
| `conftest.py` | Fixtures: `labor`, `auftrag_factory`, `api` (DRF-APIClient), `seed` |
| `test_regeln.py` | R1–R5: Anlage, Material × Verfahren, Angulation, Wunschtermin |
| `test_statuswechsel.py` | R6–R8: erlaubte/verbotene Übergänge, Ereignis entsteht, Endzustände |
| `test_api.py` | Endpunkte, Felder, Fehlerformat, Filter, Paginierung, 404 |
| `test_kennzahlen.py` | Aggregate gegen bekannte Datenmenge |

Beispiel:

```python
import pytest
from rest_framework.exceptions import ValidationError
from auftraege import services
from auftraege.choices import Indikation, Material, Verfahren

pytestmark = pytest.mark.django_db


def test_teleskop_ohne_mundsituation_wird_abgelehnt(labor):
    with pytest.raises(ValidationError) as fehler:
        services.lege_auftrag_an(daten={
            "labor": labor,
            "indikation": Indikation.TELESKOP,
            "material": Material.COCR_HYBRID,
            "verfahren": Verfahren.HYBRID,
            "stl_konstruktion": "konstruktion.stl",
            "prioritaet": "normal",
            "wunschtermin": "2099-01-01",
        })
    assert "Mundsituation" in str(fehler.value)


def test_verbotener_uebergang_wird_abgelehnt(auftrag_factory):
    auftrag = auftrag_factory(status="in_fertigung")
    with pytest.raises(ValidationError):
        services.wechsle_status(auftrag=auftrag, ziel="abgeschlossen")
    auftrag.refresh_from_db()
    assert auftrag.status == "in_fertigung"
    assert auftrag.ereignisse.count() == 1


def test_statuswechsel_schreibt_ereignis(auftrag_factory):
    auftrag = auftrag_factory(status="eingegangen")
    services.wechsle_status(auftrag=auftrag, ziel="geprueft", kommentar="Daten plausibel")
    ereignis = auftrag.ereignisse.last()
    assert ereignis.von_status == "eingegangen"
    assert ereignis.nach_status == "geprueft"
```

Regeln für Tests:

- Ein Test = ein Verhalten, Name auf Deutsch (`test_..._wird_abgelehnt`)
- Kein Test gegen Implementierungsdetails (kein `mock` auf interne Funktionen)
- API-Tests prüfen den **Vertrag**: Feldnamen, Statuscodes, Fehlertexte, Paginierung
- Zeitabhängiges über `freezegun` **nicht** nötig – `wunschtermin` weit in der Zukunft/Vergangenheit wählen
- Coverage-Ziel: alle Service-Zweige; keine Zahl als Selbstzweck

## Migrationen

- `makemigrations` committen, Datei nie von Hand umschreiben (außer bewusst und dokumentiert)
- Vor jedem PR: `python manage.py makemigrations --check --dry-run` (muss „No changes" sagen)
- Datenmigrationen nur, wenn nötig, mit `RunPython` und umkehrbarer Funktion

## Performance und Datenbank

- `select_related("labor")` in jeder Auftrags-Query
- `prefetch_related("ereignisse")` nur im Detail
- Kennzahlen in **einer** Query je Kennzahl, nicht pro Auftrag
- Indizes: `(status, wunschtermin)`, `verfahren`, `labor` (FK ist indiziert)
- Keine Python-Schleife über alle Aufträge für Aggregate

## Fallstricke

| Fallstrick | Richtig |
|---|---|
| Status im Serializer setzen | Nur `services.wechsle_status()` |
| Regel in Serializer **und** Service | Nur im Service |
| `DELETE` erlauben | `http_method_names` begrenzen |
| `ereignisse` in der Liste | Nur im Detail |
| N+1 bei `labor.name` | `select_related` |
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
| Registrierung ohne Validierung | `validate_password` von Django nutzen, Fehler am Feld `passwort` |
| Seed ohne `--reset` | Idempotenz über `--reset` |

## Definition of Done (Backend)

- [ ] Regel im Service, Test deckt Ablehnung **und** Erfolgsfall ab
- [ ] `pytest` grün, `ruff check .` grün
- [ ] `makemigrations --check --dry-run` ohne Änderungen
- [ ] API-Antwort enthält alle Felder, die das Frontend nutzt
- [ ] Fehlermeldungen deutsch und handlungsleitend
- [ ] Logzeile für neue fachliche Ereignisse ergänzt und in `doku/prozesse.md` beschrieben
- [ ] Seed-Daten laufen weiter (`seed_demo --reset`)
