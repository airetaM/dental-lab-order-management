# Plan: Labor-Queue (Demo)

Kleine Demo-App, die den Weg eines Laborauftrags durch eine Fertigungsqueue zeigt.
Zweck: Frontend, API, Fachregel, Datenbank, Tests und CI in einem Durchstich.
Kein Produkt. Keine Rollen, kein Deployment.

Anmeldung und Registrierung gehören dazu, damit die Queue nicht offen im Netz steht.
Für die Vorführung gibt es einen Testaccount und einen Button, der dessen Daten einträgt.

## Stack

| Teil | Technologie |
|---|---|
| Frontend | Vue 3 + TypeScript (strict) + Vite, Pinia, axios, reines CSS |
| Frontend-Tests | Vitest + @vue/test-utils + happy-dom |
| Backend | Python 3.12, Django 5, DRF, PostgreSQL 16 |
| Backend-Tests | pytest + pytest-django, ruff |
| CI | GitHub Actions (backend, frontend) |
| Lokale DB | Podman 5 (Podman Machine), Postgres im Container |

## Starten der Umsetzung

Im Chat `/gauntlet` ausführen. Der Orchestrator arbeitet die Schritte unten ab,
jeden Schritt mit Implementer → Verifier → Commit. Er stoppt erst, wenn alle
Kästchen abgehakt sind.

## Schritte

- [x] 1. **Grundgerüst** – `compose.yaml` (nur Postgres, über Podman), `backend/` (Django-Projekt + DRF), `frontend/` (Vite + Vue + TS), `.env.example`, `.gitignore`, README-Skelett. Beide Seiten starten leer.
- [x] 2. **Datenmodell** – `Labor`, `Auftrag`, `StatusEreignis` mit Migrationen, Django-Admin zum Anschauen.
- [x] 3. **Anmeldung im Backend** – Registrierung, Anmeldung, Abmeldung, eigenes Konto abfragen; Token-Auth; alle anderen `/api/`-Endpunkte nur für angemeldete Nutzer. Tests für Registrierung, doppelten Namen, falsches Passwort, Zugriff ohne Token.
- [x] 4. **Fachlogik** – Statusübergänge und Validierung in `services.py`, Nummernvergabe, pytest dafür.
- [x] 5. **API** – Liste (Filter, Suche, Sortierung, Paginierung), Detail, Anlegen, Statuswechsel, Stammdaten, Kennzahlen. Tests für die wichtigsten Fälle.
- [x] 6. **Seed-Daten** – Management-Command mit ~12 Aufträgen über alle Status und einem Testkonto `demo` / `demo1234`, damit die Demo ohne Handarbeit etwas zeigt.
- [x] 7. **Frontend-Basis** – axios-Client mit Token-Header und einem Fehlerpfad, Typen zu den API-Antworten, Pinia-Stores für Sitzung und Aufträge.
- [x] 8. **Anmelde-Ansicht** – Anmelden und Registrieren umschaltbar, Feldfehler aus der API am Feld. Dazu der Button **„Demo-Zugang verwenden“**: trägt die Zugangsdaten des Testkontos ein und meldet direkt an.
- [x] 9. **Queue-Ansicht** – Tabelle mit Filterleiste, Suche, Sortierung, Lade-/Leer-/Fehlerzustand.
- [x] 10. **Detail-Ansicht** – Panel mit Kopfdaten, Ereignisverlauf und Statuswechsel inkl. Kommentar.
- [x] 11. **Auftrag anlegen** – Formular mit Validierung, Feldfehler aus der API am Feld.
- [x] 12. **Tests und CI** – Vitest für Store und Komponenten, GitHub Actions für beide Seiten, Branch-Schutz dokumentiert.
- [x] 13. **Doku** – README mit Start in fünf Befehlen, Testzugang, Grenzen und getroffenen Entscheidungen.

## Fertig, wenn

- `podman machine start`, `podman compose up -d db`, `migrate`, `seed_demo`, `runserver` und `npm run dev` laufen.
- Ohne Anmeldung zeigt die App die Anmelde-Ansicht, nicht die Queue.
- Der Demo-Button meldet mit `demo` / `demo1234` an, ohne dass etwas getippt werden muss.
- Registrierung mit neuem Namen funktioniert, ein zweiter Versuch mit demselben Namen wird verständlich abgelehnt.
- `pytest` und `npm run test` grün, `npm run build` grün.
- Alle Schritte oben abgehakt.
- README erklärt Start, Testzugang und Grenzen in unter einer Minute Lesezeit.

## Leitlinien (mehr nicht)

- **Domäne:** Ein Dentallabor bestellt Halbzeug (Gerüst, Steg, Abutment, Teleskoparbeit). Status: `eingegangen → geprueft → in_fertigung → nacharbeit → versandt → abgeschlossen`, plus `storniert`.
- **Deutsch** in UI, Fehlermeldungen, Doku und Commit-Betreff; technische Bezeichner englisch.
- **Fachregeln ins Backend**, nicht ins Frontend. Das Frontend zeigt nur, was die API liefert.
- **Anmeldung:** Django-Nutzer mit Token, kein Rollenmodell. Testkonto `demo` / `demo1234`, angelegt vom Seed-Command und im README genannt. Die Zugangsdaten stehen an genau einer Stelle im Frontend (`src/config.ts`), damit der Demo-Button und der Seed nicht auseinanderlaufen.
- **Keine echten Firmennamen**, keine personenbezogenen Daten in Seed-Daten.
- **Container nur mit Podman.** Docker Desktop wird nicht verwendet, `docker`-Befehle gehören nicht ins Projekt. Compose läuft als `podman compose`; das Compose-File heißt `compose.yaml`.
- Alles andere – Feldnamen, Endpunkte, Aussehen – entscheidet der Implementer.
