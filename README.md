# Labor-Queue

Kleine Demo-App, die den Weg eines Laborauftrags durch eine Fertigungsqueue zeigt:
anmelden, Queue filtern, Auftrag öffnen, Status wechseln, Auftrag anlegen.
Ein Durchstich durch Frontend, API, Fachregel, Datenbank, Tests und CI – kein
Produkt, kein Deployment.

## Stack

| Teil | Technologie |
|---|---|
| Frontend | Vue 3 + TypeScript (strict) + Vite, Pinia, axios, reines CSS |
| Frontend-Tests | Vitest + @vue/test-utils + happy-dom |
| Backend | Python 3.12+, Django 5, Django REST Framework, PostgreSQL 16 |
| Backend-Tests | pytest + pytest-django, ruff |
| Lokale Datenbank | Podman 5 mit Postgres-Container |
| CI | GitHub Actions (`Backend`, `Frontend`) |

Voraussetzungen: Python 3.12 oder neuer, Node.js 20+, Podman 5 mit Compose-Provider.
Docker wird nicht verwendet. Auf macOS läuft die Datenbank in einer Podman Machine.
Der Startbefehl nennt `python3.13`; heißt der Interpreter anders, den passenden Namen
mit Version 3.12 oder neuer einsetzen.

## Start in fünf Befehlen

Alle Befehle starten im Projektordner. Schritte 1–3 laufen nacheinander,
Schritte 4 und 5 jeweils in einem eigenen Terminal.

1. **Konfiguration anlegen**

   ```bash
   cp .env.example .env
   ```

2. **Datenbank starten** (Podman Machine nur einmal pro Sitzung)

   ```bash
   podman machine start; podman compose up -d db
   ```

3. **Backend einrichten, migrieren, Demo-Daten anlegen**

   ```bash
   cd backend && python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python manage.py migrate && .venv/bin/python manage.py seed_demo
   ```

4. **Backend starten**

   ```bash
   cd backend && .venv/bin/python manage.py runserver
   ```

5. **Frontend starten**

   ```bash
   cd frontend && npm install && npm run dev
   ```

Backend: `http://localhost:8000`, Frontend: `http://localhost:5173`.
Das Frontend nutzt `http://localhost:8000/api` als Vorgabe; abweichend lässt sich
`frontend/.env` nach dem Muster von `frontend/.env.example` anlegen.

`seed_demo` ist idempotent. Für frische Demo-Daten im Ordner `backend`:
`.venv/bin/python manage.py seed_demo --reset`.

## Testzugang

Benutzername `demo`, Passwort `demo1234` (angelegt vom Seed-Command).
Der Button **„Demo-Zugang verwenden“** trägt die Daten ein und meldet direkt an.

## Kurzer Rundgang

1. Anmelden – von Hand oder über den Demo-Button.
2. In der Queue filtern, suchen und sortieren; die Paginierung wechselt die Seite.
3. Einen Auftrag öffnen: Kopfdaten, Ereignisverlauf und Statuswechsel.
4. Status wechseln, bei Bedarf mit Kommentar (Pflicht bei `storniert`).
5. Über das Formular einen neuen Auftrag anlegen; Feldfehler kommen aus der API.

## Tests und Prüfungen

Backend (im Ordner `backend`, `.venv` wird direkt über den Pfad angesprochen –
keine Aktivierung nötig; die Datenbank muss laufen):

```bash
.venv/bin/python -m pytest -q
.venv/bin/python -m ruff check .
.venv/bin/python -m ruff format --check .
```

Frontend (im Ordner `frontend`):

```bash
npm run lint
npm run type-check
npm run test
npm run build
```

## Grenzen

- Kein Deployment und kein Produktivbetrieb; die Demo läuft lokal.
- Keine Rollen oder Rechte: Jeder angemeldete Nutzer sieht alle Aufträge.
- Das Token liegt im `localStorage` (`laborqueue.token`) – für die Demo in
  Ordnung, für eine Produktion nicht.
- Kein Router im Frontend: Detail und Anlegen erscheinen als Panels.
- Die Auswahlwerte in Filter und Anlegen spiegeln `backend/auftraege/choices.py`;
  Änderungen dort müssen im Frontend nachgezogen werden.
- Seed-Labore und Ansprechpartner sind erfunden, es gibt keine echten Firmen-
  oder Personendaten.

## Getroffene Entscheidungen

- Fachregeln stehen ausschließlich im Backend (`auftraege/services.py`); das
  Frontend zeigt nur, was die API liefert.
- Demo-Zugangsdaten stehen an genau einer Stelle im Frontend
  (`frontend/src/config.ts`) und im Seed-Command.
- Statuskette: `eingegangen → geprueft → in_fertigung → nacharbeit → versandt →
  abgeschlossen`, dazu `storniert` nur mit Kommentar. Nummern laufen als
  `AU-<Jahr>-<laufend>`.
- Container nur mit Podman; Compose läuft als `podman compose` mit dem
  Projektnamen `laborqueue`.
- Die CI nutzt den Postgres-Service-Container von GitHub Actions, nicht Podman.

## Datenbank stoppen

```bash
podman compose down
```

Die Daten bleiben im Volume erhalten. Logs: `podman logs laborqueue-db`.
`podman compose` reicht den Aufruf an einen Compose-Provider weiter
(`podman-compose` oder die Compose-CLI). Fehlt beides: `brew install podman-compose`.

## CI und Branch-Schutz

Die Workflows `.github/workflows/backend.yml` und `frontend.yml` laufen bei Push
auf `main` und bei Pull Requests. Wie `main` geschützt wird und welche Checks
Pflicht sind, steht in `.github/branch-schutz.md`.
