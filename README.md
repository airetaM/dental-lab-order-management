# Dental Lab Order Management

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

Backend: `http://127.0.0.1:8000`, Frontend: `http://localhost:5173`.
Das Frontend nutzt `http://127.0.0.1:8000/api` als Vorgabe; abweichend lässt sich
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
4. Status wechseln, bei Bedarf mit Kommentar (Pflicht bei `cancelled`).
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

Dieselben Aufrufe liegen als VS Code Tasks bereit (`Terminal → Run Task…`).

## VS Code: Tasks und Debuggen

`.vscode/tasks.json` und `.vscode/launch.json` sind eingecheckt; der übrige
Inhalt von `.vscode/` bleibt ignoriert.

**Erster Start nach dem Klonen:** ein Task genügt – `Ersteinrichtung: alles`
fragt nach dem Python-Interpreter, startet die Datenbank, legt `.venv` an,
migriert, seedet und ruft `npm install`.

**Danach jeden Tag:** `Demo: Datenbank, Backend, Frontend` – startet die
Datenbank, dann Backend und Frontend parallel.

| Task | Wirkung |
|---|---|
| `Ersteinrichtung: alles` | Datenbank starten, `.venv` + Abhängigkeiten, `migrate`, `seed_demo`, `npm install` |
| `Datenbank: starten` / `Datenbank: stoppen` | `podman machine start` und `podman compose up -d db` bzw. `podman compose down` |
| `Backend: einrichten` / `Backend: migrieren` / `Backend: Demo-Daten anlegen` | die Einzelschritte der Ersteinrichtung |
| `Backend: Server` | `manage.py runserver` in `backend/` |
| `Backend: Server mit Debug-Port` | `manage.py runserver` über `debugpy` auf Port 5678, wartet auf den Attach |
| `Backend: Tests` / `Backend: Lint` / `Backend: Format prüfen` | pytest und ruff |
| `Frontend: installieren` | `npm install` in `frontend/` |
| `Frontend: Dev-Server` | `npm run dev` |
| `Frontend: Tests` / `Frontend: Lint` / `Frontend: Typprüfung` / `Frontend: Build` | die npm-Skripte von oben |
| `Prüfen: alles` | alle Prüfungen aus Backend und Frontend parallel (Standard-Testtask) |
| `Demo: Backend und Frontend` | Backend und Frontend parallel, ohne Datenbank-Task |
| `Demo: Datenbank, Backend, Frontend` | wie oben, aber davor die Datenbank |

`Cmd+Shift+B` startet `Frontend: Build`. `Backend: Server` und
`Frontend: Dev-Server` laufen im Hintergrund; beenden lassen sie sich über das
Papierkorb-Symbol im Terminal-Panel. Die Backend-Tasks rufen den Interpreter
direkt aus `.venv` auf (Unix: `.venv/bin/`, Windows: `.venv/Scripts/`), eine
Aktivierung ist also nicht nötig.

### Debuggen (`Run and Debug`, `F5`)

| Konfiguration | Wirkung |
|---|---|
| `Backend: Django` | startet `manage.py runserver` mit Debugger, ohne Auto-Reload – Breakpoints greifen |
| `Backend: aktuellen Test` / `Backend: alle Tests` | pytest unter dem Debugger, Einstieg in Fremdcode erlaubt |
| `Backend: Attach (Port 5678)` | hängt sich an den Task `Backend: Server mit Debug-Port` |
| `Frontend: Chrome` | startet Chrome auf `http://localhost:5173` (Dev-Server wird per `preLaunchTask` gestartet), Breakpoints in `src/` |
| `Demo: Backend und Frontend (Debug)` | Verbindung aus `Backend: Django` und `Frontend: Chrome` |

Der Backend-Debugger nutzt den Python-Debugger der Erweiterung; für den
Attach-Weg liegt `debugpy` in `requirements-dev.txt`. Der Auto-Reload ist beim
Debuggen bewusst aus: Nach einer Codeänderung die Session neu starten.
Läuft `Frontend: Dev-Server` schon, weicht Vite auf Port 5174 aus – dann den
Task beenden und `Frontend: Chrome` neu starten.

## Grenzen

- Kein Deployment und kein Produktivbetrieb; die Demo läuft lokal.
- Keine Rollen oder Rechte: Jeder angemeldete Nutzer sieht alle Aufträge.
- Das Token liegt im `localStorage` (`laborqueue.token`) – für die Demo in
  Ordnung, für eine Produktion nicht.
- Kein Router im Frontend: Detail und Anlegen erscheinen als Panels.
- Die Auswahlwerte in Filter und Anlegen spiegeln `backend/orders/choices.py`;
  Änderungen dort müssen im Frontend nachgezogen werden.
- Seed-Labore und Ansprechpartner sind erfunden, es gibt keine echten Firmen-
  oder Personendaten.

## Getroffene Entscheidungen

- Fachregeln stehen ausschließlich im Backend (`orders/services.py`); das
  Frontend zeigt nur, was die API liefert.
- Demo-Zugangsdaten stehen an genau einer Stelle im Frontend
  (`frontend/src/config.ts`) und im Seed-Command.
- Statuskette: `received → checked → in_production → rework → shipped →
  completed`, dazu `cancelled` nur mit Kommentar. Nummern laufen als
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
