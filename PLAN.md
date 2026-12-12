# Plan: Labor-Queue (Demo)

Kleine Demo-App, die den Weg eines Laborauftrags durch eine Fertigungsqueue zeigt.
Zweck: Frontend, API, Fachregel, Datenbank, Tests und CI in einem Durchstich.
Kein Produkt. Keine Auth, keine Rollen, kein Deployment.

## Stack

| Teil | Technologie |
|---|---|
| Frontend | Vue 3 + TypeScript (strict) + Vite, Pinia, axios, reines CSS |
| Frontend-Tests | Vitest + @vue/test-utils + happy-dom |
| Backend | Python 3.12, Django 5, DRF, PostgreSQL 16 |
| Backend-Tests | pytest + pytest-django, ruff |
| CI | GitHub Actions (backend, frontend) |
| Lokale DB | Docker Compose |

## Starten der Umsetzung

Im Chat `/gauntlet` ausführen. Der Orchestrator arbeitet die Schritte unten ab,
jeden Schritt mit Implementer → Verifier → Commit. Er stoppt erst, wenn alle
Kästchen abgehakt sind.

## Schritte

- [ ] 1. **Grundgerüst** – `docker-compose.yml` (nur Postgres), `backend/` (Django-Projekt + DRF), `frontend/` (Vite + Vue + TS), `.env.example`, `.gitignore`, README-Skelett. Beide Seiten starten leer.
- [ ] 2. **Datenmodell** – `Labor`, `Auftrag`, `StatusEreignis` mit Migrationen, Django-Admin zum Anschauen.
- [ ] 3. **Fachlogik** – Statusübergänge und Validierung in `services.py`, Nummernvergabe, pytest dafür.
- [ ] 4. **API** – Liste (Filter, Suche, Sortierung, Paginierung), Detail, Anlegen, Statuswechsel, Stammdaten, Kennzahlen. Tests für die wichtigsten Fälle.
- [ ] 5. **Seed-Daten** – Management-Command mit ~12 Aufträgen über alle Status, damit die Demo ohne Handarbeit etwas zeigt.
- [ ] 6. **Frontend-Basis** – axios-Client mit einem Fehlerpfad, Typen zu den API-Antworten, Pinia-Store.
- [ ] 7. **Queue-Ansicht** – Tabelle mit Filterleiste, Suche, Sortierung, Lade-/Leer-/Fehlerzustand.
- [ ] 8. **Detail-Ansicht** – Panel mit Kopfdaten, Ereignisverlauf und Statuswechsel inkl. Kommentar.
- [ ] 9. **Auftrag anlegen** – Formular mit Validierung, Feldfehler aus der API am Feld.
- [ ] 10. **Tests und CI** – Vitest für Store und Komponenten, GitHub Actions für beide Seiten, Branch-Schutz dokumentiert.
- [ ] 11. **Doku** – README mit Start in fünf Befehlen, Grenzen und getroffenen Entscheidungen.

## Fertig, wenn

- `docker compose up -d db`, `migrate`, `seed_demo`, `runserver` und `npm run dev` laufen.
- `pytest` und `npm run test` grün, `npm run build` grün.
- Alle Schritte oben abgehakt.
- README erklärt Start und Grenzen in unter einer Minute Lesezeit.

## Leitlinien (mehr nicht)

- **Domäne:** Ein Dentallabor bestellt Halbzeug (Gerüst, Steg, Abutment, Teleskoparbeit). Status: `eingegangen → geprueft → in_fertigung → nacharbeit → versandt → abgeschlossen`, plus `storniert`.
- **Deutsch** in UI, Fehlermeldungen, Doku und Commit-Betreff; technische Bezeichner englisch.
- **Fachregeln ins Backend**, nicht ins Frontend. Das Frontend zeigt nur, was die API liefert.
- **Keine echten Firmennamen**, keine personenbezogenen Daten in Seed-Daten.
- Alles andere – Feldnamen, Endpunkte, Aussehen – entscheidet der Implementer.
