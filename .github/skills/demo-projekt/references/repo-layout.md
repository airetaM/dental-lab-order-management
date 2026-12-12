# Repo-Layout, Umgebung und Befehle

## Zielbild

```
LaborQueue/
├─ .github/
│  ├─ workflows/backend.yml
│  ├─ workflows/frontend.yml
│  ├─ pull_request_template.md
│  └─ skills/…
├─ backend/
│  ├─ manage.py
│  ├─ requirements.txt          # Django, DRF, psycopg, cors-headers, dj-database-url, python-dotenv
│  ├─ requirements-dev.txt      # -r requirements.txt, pytest, pytest-django, pytest-cov, ruff
│  ├─ pyproject.toml            # ruff-Konfiguration, pytest-Settings
│  ├─ .env.example
│  ├─ config/
│  │  ├─ settings.py            # liest Umgebungsvariablen
│  │  ├─ urls.py                # /api/ → auftraege.urls
│  │  ├─ wsgi.py, asgi.py
│  └─ auftraege/
│     ├─ apps.py
│     ├─ models.py
│     ├─ choices.py
│     ├─ services.py
│     ├─ filters.py
│     ├─ serializers.py
│     ├─ views.py
│     ├─ urls.py
│     ├─ admin.py
│     ├─ migrations/
│     ├─ management/commands/seed_demo.py
│     └─ tests/
│        ├─ conftest.py
│        ├─ test_regeln.py
│        ├─ test_statuswechsel.py
│        ├─ test_api.py
│        └─ test_kennzahlen.py
├─ frontend/
│  ├─ index.html
│  ├─ package.json
│  ├─ vite.config.ts            # inkl. Vitest-Konfiguration
│  ├─ tsconfig.json             # strict, Alias @/*
│  ├─ eslint.config.js
│  ├─ .env.example              # VITE_API_BASE_URL
│  └─ src/
│     ├─ main.ts
│     ├─ App.vue
│     ├─ env.d.ts
│     ├─ types/                 # auftraege.ts, labor.ts
│     ├─ api/client.ts
│     ├─ api/auftraege.ts
│     ├─ stores/auftraege.ts
│     ├─ components/
│     │  ├─ KennzahlenLeiste.vue
│     │  ├─ FilterLeiste.vue
│     │  ├─ AuftragTabelle.vue
│     │  ├─ StatusBadge.vue
│     │  ├─ AuftragDetail.vue
│     │  ├─ StatusVerlauf.vue
│     │  └─ AuftragFormular.vue
│     ├─ styles/tokens.css
│     ├─ styles/basis.css
│     └─ utils/datum.ts
├─ doku/
│  ├─ architektur.md
│  ├─ prozesse.md
│  ├─ api.md
│  └─ entscheidungen.md
├─ docker-compose.yml
├─ README.md
├─ .env.example
├─ .gitignore
└─ todo.md
```

## Ports und Adressen

| Dienst | Adresse |
|---|---|
| Django | `http://localhost:8000` |
| API | `http://localhost:8000/api/` |
| Django-Admin | `http://localhost:8000/admin/` |
| Vite-Dev-Server | `http://localhost:5173` |
| PostgreSQL | `localhost:5432`, DB `laborqueue`, User `laborqueue` |

## docker-compose.yml (nur Datenbank)

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: laborqueue
      POSTGRES_USER: laborqueue
      POSTGRES_PASSWORD: laborqueue
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U laborqueue -d laborqueue"]
      interval: 5s
      timeout: 3s
      retries: 10
volumes:
  pgdata:
```

## Umgebungsvariablen

### Backend (`backend/.env`)

| Variable | Beispiel | Zweck |
|---|---|---|
| `DJANGO_DEBUG` | `true` | Debug an/aus |
| `DJANGO_SECRET_KEY` | lokal beliebig | **nie** committen |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Hosts |
| `DATABASE_URL` | `postgres://laborqueue:laborqueue@localhost:5432/laborqueue` | DB-Verbindung |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Dev-Frontend |
| `LOG_LEVEL` | `INFO` | Logausgabe |

### Frontend (`frontend/.env`)

| Variable | Beispiel |
|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000/api` |

`.env` steht in `.gitignore`, `.env.example` wird committet.

## Befehle

```bash
# 1. Datenbank
docker compose up -d db

# 2. Backend
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # Werte prüfen
python manage.py migrate
python manage.py seed_demo --reset
python manage.py runserver 8000

# 3. Backend-Tests / Lint
pytest -q
pytest --cov=auftraege --cov-report=term-missing
ruff check . && ruff format --check .

# 4. Frontend
cd ../frontend
npm ci
cp .env.example .env
npm run dev        # http://localhost:5173
npm run test       # Vitest, einmalig
npm run test:watch
npm run type-check # vue-tsc --noEmit
npm run lint
npm run build
```

## .gitignore (Mindestinhalt)

```gitignore
# Python
.venv/
__pycache__/
*.pyc
.pytest_cache/
.coverage
htmlcov/

# Node
node_modules/
dist/
*.tsbuildinfo

# Umgebung
.env
.env.*
!.env.example

# Sonstiges
.DS_Store
*.log
```

## Wohin gehört eine neue Datei?

| Vorhaben | Ort |
|---|---|
| Neue Fachregel | `backend/auftraege/services.py` + `tests/test_regeln.py` |
| Neues Feld/Modell | `models.py`, Migration, Serializer, ggf. `choices.py`, Doku |
| Neuer Endpunkt | `views.py`, `urls.py`, `serializers.py`, Test, `api-kontrakt.md`, `doku/api.md` |
| Neue Abfrage/Filter | `filters.py` + API-Test |
| Neue UI-Komponente | `frontend/src/components/` + `*.spec.ts` daneben |
| Neue API-Form | `frontend/src/types/` (spiegelt `api-kontrakt.md`) |
| Neue API-Funktion im Frontend | `frontend/src/api/auftraege.ts` |
| Neuer Zustand | `stores/auftraege.ts` (nicht in Komponenten duplizieren) |
| Neue Demo-Daten | `management/commands/seed_demo.py` |
| Neue Designvariable | `styles/tokens.css` (nicht hartkodiert im Bauteil) |
| Grundsatzentscheidung | `doku/entscheidungen.md` |

## Lokale Stolpersteine

| Problem | Ursache / Lösung |
|---|---|
| `docker compose up` scheitert: Port 5432 belegt | Lokale Postgres-Instanz stoppen oder Port `"5433:5432"` und `DATABASE_URL` anpassen |
| `django.db.utils.OperationalError` | DB-Container läuft noch nicht – `healthcheck` abwarten oder kurz erneut starten |
| CORS-Fehler im Browser | `CORS_ALLOWED_ORIGINS` prüfen, Frontend-URL exakt (`http://localhost:5173`) |
| `npm run dev` zeigt leere Liste | Backend nicht gestartet oder `VITE_API_BASE_URL` falsch; Netzwerk-Tab prüfen |
| Migration fehlt in CI | `makemigrations --check --dry-run` lokal laufen lassen |
| Seed doppelt ausgeführt | `--reset` verwenden (idempotent) |
| Zeitversatz bei Zeitstempeln | `USE_TZ = True`, `TIME_ZONE = "Europe/Berlin"`, in Tests `timezone.now()` |
