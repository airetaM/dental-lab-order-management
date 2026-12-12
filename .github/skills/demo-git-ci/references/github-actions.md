# GitHub-Actions-Workflows

Zwei Dateien, beide laufen bei jedem Push auf `main` und bei jedem Pull Request. Bewusst **ohne** `paths`-Filter: Required Status Checks und Pfadfilter vertragen sich nicht (der Check bleibt sonst „pending").

## `.github/workflows/backend.yml`

```yaml
name: Backend

on:
  push:
    branches: [main]
  pull_request:

concurrency:
  group: backend-${{ github.ref }}
  cancel-in-progress: true

jobs:
  backend:
    name: Backend
    runs-on: ubuntu-latest

    services:
      db:
        image: postgres:16-alpine
        env:
          POSTGRES_DB: laborqueue
          POSTGRES_USER: laborqueue
          POSTGRES_PASSWORD: laborqueue
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U laborqueue -d laborqueue"
          --health-interval 5s
          --health-timeout 3s
          --health-retries 10

    env:
      DATABASE_URL: postgres://laborqueue:laborqueue@localhost:5432/laborqueue
      DJANGO_SECRET_KEY: ci-only-nicht-produktiv
      DJANGO_DEBUG: "false"
      DJANGO_ALLOWED_HOSTS: localhost,127.0.0.1
      CORS_ALLOWED_ORIGINS: http://localhost:5173
      LOG_LEVEL: WARNING

    defaults:
      run:
        working-directory: backend

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
          cache-dependency-path: backend/requirements-dev.txt

      - name: Abhängigkeiten installieren
        run: pip install -r requirements-dev.txt

      - name: Lint
        run: ruff check .

      - name: Formatierung
        run: ruff format --check .

      - name: Keine fehlenden Migrationen
        run: python manage.py makemigrations --check --dry-run

      - name: Tests
        run: pytest --cov=auftraege --cov-report=term-missing
```

## `.github/workflows/frontend.yml`

```yaml
name: Frontend

on:
  push:
    branches: [main]
  pull_request:

concurrency:
  group: frontend-${{ github.ref }}
  cancel-in-progress: true

jobs:
  frontend:
    name: Frontend
    runs-on: ubuntu-latest

    defaults:
      run:
        working-directory: frontend

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
          cache-dependency-path: frontend/package-lock.json

      - name: Abhängigkeiten installieren
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Typprüfung
        run: npm run type-check

      - name: Tests
        run: npm run test

      - name: Build
        run: npm run build
```

## `.github/pull_request_template.md`

```markdown
## Was
<!-- Kurz: was ändert sich fachlich? -->

## Warum
<!-- Bezug zur Anforderung oder zum Fehlerbild -->

## Wie geprüft
- [ ] `pytest` grün
- [ ] `npm run test` grün
- [ ] `npm run type-check` und `npm run build` grün
- [ ] manuell im Browser geprüft (welcher Fall?)

## Kontrakt und Doku
- [ ] keine API-Änderung
- [ ] oder: Typen im Frontend, `doku/api.md` und `doku/prozesse.md` aktualisiert

## Screenshot (bei UI-Änderung)
```

## Hinweise zur Einrichtung

| Thema | Vorgehen |
|---|---|
| Node-Version | `22`; bei Umstieg `setup-node` **und** `engines` in `package.json` anpassen |
| TypeScript | `npm run build` fährt `vue-tsc`; der separate `type-check`-Schritt macht Typfehler früh sichtbar |
| Python-Version | `3.12`; `python-version` in beiden Stellen (Workflow, README) gleich halten |
| Postgres | Service-Container des Runners, Host ist `localhost` (nicht `db`) – CI nutzt kein Podman |
| Cache | pip über `requirements-dev.txt`, npm über `package-lock.json` |
| Secrets | keine nötig; Testwerte stehen als `env` im Workflow |
| Status-Checks | Namen `Backend` und `Frontend` im Branch-Schutz auswählen |
| Laufzeit | beide Jobs unter 3 Minuten; bei Überschreitung zuerst Cache prüfen |

## Wenn ein Workflow rot ist

1. Job öffnen, **ersten** Fehler lesen (nicht den letzten Folgefehler).
2. Lokal denselben Befehl im selben Verzeichnis ausführen.
3. Bei DB-Fehlern: Healthcheck-Optionen prüfen, dann `DATABASE_URL`.
4. Bei Migrationsfehlern: `python manage.py makemigrations` lokal, Migration committen.
5. Bei Frontend: `package-lock.json` nachziehen (`npm install`), dann `npm ci` testen.
6. Workflow-Änderungen immer mit einem echten Push prüfen, nicht nur lokal „denken".
