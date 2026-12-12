# Labor-Queue

Kleine Demo-App, die den Weg eines Laborauftrags durch eine Fertigungsqueue zeigt.
Kein Produkt, kein Deployment – ein Durchstich durch Frontend, API, Fachregel,
Datenbank, Tests und CI.

## Stack

| Teil | Technologie |
|---|---|
| Frontend | Vue 3 + TypeScript (strict) + Vite, Pinia, axios, reines CSS |
| Frontend-Tests | Vitest + @vue/test-utils + happy-dom |
| Backend | Python 3.12, Django 5, Django REST Framework, PostgreSQL 16 |
| Backend-Tests | pytest + pytest-django, ruff |
| Lokale Datenbank | Docker Compose (nur Postgres) |

## Starten

Voraussetzungen: Python 3.12, Node.js 20+, Docker.

```bash
# 1. Konfiguration anlegen
cp .env.example .env

# 2. Datenbank starten
docker compose up -d db

# 3. Backend einrichten
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
python manage.py migrate
python manage.py runserver

# 4. Frontend in einem zweiten Terminal
cd frontend
npm install
npm run dev
```

Das Backend läuft auf `http://localhost:8000`, das Frontend auf `http://localhost:5173`.

## Tests und Prüfungen

```bash
# Backend (im Ordner backend, .venv aktiv)
pytest -q
ruff check .

# Frontend (im Ordner frontend)
npm run test
npm run build
npm run lint
```

## Stand

Das Grundgerüst steht: Beide Seiten starten leer. Datenmodell, Anmeldung,
Queue-Ansicht, Detail, Anlage, Seed-Daten, Tests für die Fachlogik und CI folgen
in den nächsten Schritten. Details zu Start, Testzugang und Grenzen kommen mit
der fertigen Doku.
