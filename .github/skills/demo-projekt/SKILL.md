---
name: demo-projekt
description: 'Projekt-Skill für das Demo-Tool Labor-Queue (Labor-Auftragserfassung + Fertigungsqueue). Legt Stack, Repo-Layout, Domänenregeln, API-Kontrakt, Definition of Done und Scope-Grenzen fest. USE FOR: Projekt aufsetzen, Ordner und Benennung festlegen, entscheiden ob ein Feature in den Demo-Umfang gehört, Domänenregeln anwenden (Teleskop braucht Scan, Material × Verfahren, Statusübergänge), Fragen wie "wohin gehört diese Datei" oder "wann ist ein Task fertig". DO NOT USE FOR: Vue-Komponenten, Store und Vitest im Detail (demo-frontend), Django-Modelle, Endpunkte und pytest im Detail (demo-backend), Git- und CI-Befehle (demo-git-ci), Demo-Ablauf und Präsentation (demo-praesentation).'
argument-hint: 'Aufgabe im Demo-Projekt: Feature, Ordner, Definition of Done, Scope-Frage'
---

# Labor-Queue – Demo-Tool (Projekt-Skill)

Dieses Repo enthält ein **kleines, lauffähiges Beispiel-Tool**: **Labor-Auftragserfassung und Fertigungsqueue** für Dentallabore. Es zeigt Frontend, Backend, Datenbank, Tests, Git-Workflow und CI an einer realistischen Fachdomäne.

Leitsatz: **Nicht Feature-Vollständigkeit, sondern belegbare Arbeitsweise.** Lieber drei Features vollständig (Modell, Endpunkt, UI, Tests, CI, Doku) als zehn halb.

## Wann diese Skill verwenden

- Neues Projekt aufsetzen, Ordner anlegen, Datei einsortieren
- Prüfen, ob ein Wunsch-Feature in den Demo-Umfang gehört
- Domänenregeln nachschlagen (was darf ein Auftrag, welche Statusübergänge)
- Definition of Done prüfen, bevor ein Task als erledigt gilt
- Widersprüche zwischen `todo.md`, Anforderungen und Projektentscheidungen auflösen

**Nicht** hierfür: Komponenten/Store/Vitest (→ `demo-frontend`), Modelle/Endpunkte/pytest (→ `demo-backend`), Git und Actions (→ `demo-git-ci`), Demo-Ablauf (→ `demo-praesentation`).

## Was das Tool abdeckt

| Anforderung | Beleg im Tool |
|---|---|
| TypeScript (strict), Vue 3, HTML5, CSS | Typisierte Komponenten (`<script setup lang="ts">`), `types/` als einzige Quelle für API-Formen, eigenes CSS |
| State-Management, API-Integration | Pinia-Store mit typisiertem Zustand, axios-Instanz mit zentralem `anfrage<T>()` |
| Python 3, Django, REST-Endpunkte | DRF-API mit Serializern, Filtern, Paginierung, Fachlogik in Services |
| PostgreSQL, Datenbank-Abfragen | Echtes Postgres-Schema mit Migrationen, Indizes, Aggregation für Kennzahlen |
| Unit-Tests (Vitest, Jest, pytest) | pytest für Regeln/Übergänge/API, Vitest für Store und Komponenten |
| Git, Branching, Merge Requests | Feature-Branches, sprechende Commits, PR-Beschreibung, grüne Checks |
| CI/CD | GitHub Actions: Lint + Tests für Backend (Postgres-Service) und Frontend |
| Bugfixing, Logs, Doku, Support | Strukturierte Logs, Doku der Prozesse und bekannten Probleme, nachvollziehbare Statuswechsel |

## Stack (verbindlich)

| Ebene | Technologie | Version | Warum |
|---|---|---|---|
| Frontend | Vue 3 + Vite | Vue 3.5, Vite 7 | Standard-Setup für Vue 3, schneller Dev-Server |
| Sprache Frontend | TypeScript (strict) | TS 5.7, vue-tsc 2.2 | Typen als Vertrag zum API-Kontrakt, Fehler vor dem Browser |
| State | Pinia | 3.x | Offizieller Store für Vue 3, klarer Datenfluss |
| HTTP | axios | 1.7 | Instanz mit Basis-URL/Timeout, zentraler Fehlerpfad |
| Styling | reines CSS, eigene Tokens | — | Kein Framework verdeckt die CSS-Arbeit |
| Frontend-Tests | Vitest + @vue/test-utils + happy-dom | Vitest 3.x | Vite-nativ, eine Konfiguration für Build und Tests |
| Backend | Python 3 + Django + DRF | Python 3.12, Django 5.2, DRF 3.16 | ORM, Migrationen und Admin passen zum Datenmodell |
| Datenbank | PostgreSQL | 16 | Echte SQL-Aggregate für die Kennzahlen |
| Backend-Tests | pytest + pytest-django | pytest 8.x | Klare Fixtures, wenig Boilerplate |
| Lint Backend | ruff | — | Schnell, ein Tool statt drei |
| CI | GitHub Actions | — | `todo.md`: „CI/CD → github workflows" |
| Lokale DB | Docker Compose | — | Reproduzierbar, ohne lokale Postgres-Installation |

Versionen sind Startwerte. Wenn eine neuere Version installiert wird: hier nachziehen, nicht stillschweigend abweichen.

## Umfang

### MVP (muss laufen)

1. **Auftragsliste** mit Server-Filterung (Status, Verfahren, Labor, Suche) und Sortierung nach Wunschtermin
2. **Auftragsdetail** als Panel: Kopfdaten, Statusverlauf, Material, Indikation, STL-Referenzen
3. **Statuswechsel** über die API mit Prüfung der erlaubten Übergänge und Eintrag ins Ereignisprotokoll
4. **Auftrag anlegen** mit Validierung (Domänenregeln sichtbar als Feldfehler)
5. **Kennzahlen** (offene Aufträge je Status, Express-Anteil, mittlere Durchlaufzeit) als Aggregat aus der DB
6. Tests für alle Domänenregeln, ein Test je kritischem Endpunkt, Store- und Komponententest
7. CI grün, README mit Startanleitung, bekannte Grenzen dokumentiert
8. Seed-Daten, die ohne Handarbeit eine sinnvolle Demo ergeben

### Nur wenn Zeit bleibt

- Urlaubsvertretung/Vertreter im Laborstamm
- Priorität „Express" mit eigener Kennzahl
- CSV-Export der Queue
- Einfache Sprint-/Kapazitätsansicht je Verfahren

### Bewusst NICHT im Umfang

| Nicht bauen | Grund | Begründung |
|---|---|---|
| Login, Rollen, Berechtigungen | Kostet Zeit, bringt für die Demo keinen Erkenntnisgewinn | „Bewusst offen gelassen; produktiv käme Token-Auth plus Rollen Labor/Produktion dazu." |
| Router / mehrere Seiten | Ein Panel reicht für den Ablauf | „Zwei Ansichten als Panel statt Routing, damit der Ablauf ohne Navigation sichtbar bleibt." |
| Echte STL-Verarbeitung, CAM, Maschinenanbindung | Nicht leistbar und nicht nötig | „STL ist nur Metadatum (Dateiname, Pflichtfeld); Verarbeitung wäre der nächste Schritt." |
| Preise, Rechnungen, E-Rechnung | Anderes Themenfeld | „E-Rechnung wäre ein eigenes Projekt und gehört nicht in diese Demo." |
| Celery, Redis, Websockets, Docker-Deployment | Für die Demo ohne Nutzen | „Bewusst weggelassen: ein Prozess, ein Container, keine Hintergrundjobs." |
| TypeScript, UI-Component-Framework, i18n | Verdeckt die eigene Umsetzung | „Reines CSS und eigenes Komponenten-Set, damit die Umsetzung selbst sichtbar ist." |
| Vier-Augen-Freigabe, Chargenverwaltung | Regulatorik-Umfang | „Rückverfolgbarkeit ist als Ereignisprotokoll angedeutet, nicht vollständig." |

## Repo-Layout (Soll)

```
LaborQueue/
├─ .github/
│  ├─ workflows/
│  │  ├─ backend.yml          # ruff + pytest gegen Postgres-Service
│  │  └─ frontend.yml         # Lint + Vitest + Build
│  ├─ pull_request_template.md
│  └─ skills/                 # diese Skills
├─ backend/
│  ├─ manage.py
│  ├─ requirements.txt / requirements-dev.txt
│  ├─ pytest.ini (oder pyproject.toml)
│  ├─ config/                 # settings.py, urls.py, wsgi.py
│  └─ auftraege/
│     ├─ models.py            # Labor, Auftrag, StatusEreignis
│     ├─ choices.py           # Material, Verfahren, Indikation, Status
│     ├─ services.py          # Regeln, Statusübergänge
│     ├─ filters.py           # Query-Parameter → QuerySet
│     ├─ serializers.py
│     ├─ views.py, urls.py
│     ├─ admin.py
│     ├─ migrations/
│     ├─ management/commands/seed_demo.py
│     └─ tests/               # test_regeln.py, test_api.py, test_kennzahlen.py
├─ frontend/
│  ├─ index.html, vite.config.ts, tsconfig.json, package.json
│  └─ src/
│     ├─ main.ts, App.vue
│     ├─ env.d.ts
│     ├─ types/               # auftraege.ts, labor.ts (API-Formen)
│     ├─ api/                 # client.ts (axios), auftraege.ts
│     ├─ stores/auftraege.ts
│     ├─ components/          # AuftragTabelle.vue, StatusBadge.vue, ...
│     ├─ styles/              # tokens.css, basis.css
│     └─ utils/               # datum.ts, formate.ts
├─ doku/
│  ├─ architektur.md
│  ├─ prozesse.md             # Ablauf + bekannte Probleme (Support-Bezug)
│  ├─ api.md                  # Kurzfassung des Kontrakts für Leser
│  └─ entscheidungen.md       # ADR-light: Entscheidung, Grund, Alternative
├─ docker-compose.yml         # nur Postgres
├─ README.md
├─ .env.example
├─ .gitignore
└─ todo.md                    # Technik-Checkliste, keine Spec
```

Details, Befehle und Umgebungsvariablen: [repo-layout](./references/repo-layout.md).

## Befehle (Kurzfassung)

| Ziel | Befehl | Arbeitsverzeichnis |
|---|---|---|
| DB starten | `docker compose up -d db` | Repo-Wurzel |
| Backend einrichten | `python -m venv .venv && source .venv/bin/activate && pip install -r requirements-dev.txt` | `backend/` |
| Migrationen | `python manage.py migrate` | `backend/` |
| Demo-Daten | `python manage.py seed_demo --reset` | `backend/` |
| Server | `python manage.py runserver 8000` | `backend/` |
| Backend-Tests | `pytest` | `backend/` |
| Frontend einrichten | `npm ci` | `frontend/` |
| Frontend-Dev | `npm run dev` (Port 5173) | `frontend/` |
| Frontend-Tests | `npm run test` | `frontend/` |
| Lint | `ruff check .` / `npm run lint` | `backend/` / `frontend/` |
| Typprüfung | `npm run type-check` | `frontend/` |
| Build prüfen | `npm run build` | `frontend/` |

## Domäne in 60 Sekunden

```
Zahnarztpraxis → Dentallabor → Zulieferer (Industrie)
                  bestellt Halbzeug: Gerüst, Primär-/Sekundärteil, Abutment, Steg
```

- Das **Labor** ist der Kunde und der rechtliche Hersteller der Restauration; es liefert die Konstruktion (STL) und veredelt danach.
- Das Tool bildet die **Auftragsannahme und Queue** ab: Auftrag erfassen, prüfen, durch die Fertigung führen, ausliefern.
- Typischer Lebenszyklus: `eingegangen → geprueft → in_fertigung → nacharbeit → versandt → abgeschlossen` (plus `storniert`).
- Fachliche Prüfungen sind der Kern: Teleskoparbeiten brauchen die Mundsituation, Material und Verfahren müssen zusammenpassen, angulierte Kanäle bleiben unter 28°.

Vollständiges Fachmodell, Regeln und Beispieldaten: [Domäne Auftrag](./references/domaene-auftrag.md).
Endpunkte und Datenformate: [API-Kontrakt](./references/api-kontrakt.md).

**Wichtig:** Das Tool ist ein eigenständiger Übungsbau. Es bildet einen Ausschnitt der Auftragsabwicklung nach und ersetzt kein bestehendes System.

## Entwurfsentscheidungen (nicht ohne Grund ändern)

| Entscheidung | Grund | So begründen |
|---|---|---|
| Deutsche Domänenbegriffe im Code (`Auftrag`, `Labor`, `Verfahren`) | Ein Begriff in DB, API, UI, Test und Doku; keine Übersetzungsschicht | „Die Fachsprache ist deutsch, das Modell heißt genauso wie im Labor." |
| Fachlogik in `services.py`, nicht in Views oder Serializern | Regeln sind testbar ohne HTTP | „Regeln prüfe ich direkt gegen den Service, Views bleiben dünn." |
| Server-seitige Filterung und Paginierung | Zeigt echte Datenbankarbeit statt Client-Filter | „Filter laufen als Query-Parameter, die Liste bleibt auch bei vielen Aufträgen schnell." |
| Ereignisprotokoll statt nur Statusfeld | Rückverfolgbarkeit ist in der Branche Pflicht | „Jeder Wechsel wird mit Zeitpunkt und Kommentar gespeichert – wie eine Freigabehistorie." |
| Kein Router, keine Auth | Kleiner Umfang, klarer Ablauf | „Bewusst weggelassen, um den Kern in fünf Minuten zeigen zu können." |
| Vitest statt Jest | Vite-nativ, weniger Konfiguration | „Eine Konfiguration für Build und Tests, weniger bewegliche Teile." |
| TypeScript strict statt JavaScript | API-Kontrakt wird beim Kompilieren geprüft | „Der Kontrakt steht als Typ im Code, Fehler fallen vor dem Browser auf." |
| axios statt `fetch` | Instanz mit Basis-URL/Timeout, ein Fehlerpfad | „Eine Stelle für URL, Timeout und Fehlerübersetzung." |
| `todo.md` ist Checkliste, nicht Spezifikation | Es sammelt Techniken, nicht das Design | — |

## Definition of Done

Ein Task ist fertig, wenn **alle** Punkte zutreffen:

- [ ] Verhalten implementiert, kein `TODO`/`FIXME` im Diff
- [ ] Domänenregel im Service, nicht im View; Fehlermeldung auf Deutsch und verständlich
- [ ] Mindestens ein Test, der ohne die Änderung fehlschlägt; `pytest` und `npm run test` grün
- [ ] `npm run type-check` ohne Fehler, kein `any` im Diff
- [ ] API-Änderung: [api-kontrakt.md](./references/api-kontrakt.md) und `doku/api.md` nachgezogen
- [ ] Entscheidung mit Tragweite: Eintrag in `doku/entscheidungen.md`
- [ ] Prozess-/Supportrelevanz: `doku/prozesse.md` ergänzt (Fehlerbild, Logzeile)
- [ ] `npm run build` läuft; Seed-Daten ergeben weiterhin eine vorführbare Demo
- [ ] Commit-Nachricht erklären den Grund, nicht nur die Datei
- [ ] CI grün

## Dokumentation im Repo

| Datei | Inhalt | Pflege |
|---|---|---|
| `README.md` | Was es ist, Stack, Start in 5 Befehlen, Screenshot, Grenzen | Bei jeder sichtbaren Änderung |
| `doku/architektur.md` | Schichten, Datenfluss, warum getrennt | Bei Strukturänderung |
| `doku/prozesse.md` | Auftragsdurchlauf, Statusregeln, bekannte Probleme + Logzeilen | Bei Regel-/Logänderung |
| `doku/api.md` | Lesbare API-Kurzfassung mit Beispielen | Bei Endpunktänderung |
| `doku/entscheidungen.md` | Je Entscheidung: Kontext, Entscheidung, Alternative, Folge | Bei jeder Grundsatzfrage |

## Sprach- und Stilregeln

- **UI, Fehlermeldungen, Doku, Commit-Betreff:** Deutsch. **Technische Bezeichner** (`store`, `service`, `payload`): Englisch, wenn es kein Fachbegriff ist.
- Fehlermeldungen sagen, was zu tun ist: „Teleskoparbeiten benötigen die STL der Mundsituation." Nicht: „Ungültige Eingabe."
- Keine erfundenen Fachbegriffe. Im Zweifel in der Doku nachschlagen oder offen als Annahme markieren.
- Keine Emojis in Code, Doku oder Commits.

## Kennzeichnung von Aussagen

In Doku und Kommentaren unterscheidbar halten:

| Klasse | Bedeutung | Beispiel |
|---|---|---|
| **Fakt** | Durch Norm, Datenblatt oder Doku belegt | „Zirkon wird nach dem Fräsen gesintert." |
| **Vereinfachung (Demo)** | Bewusste Modellvereinfachung | „Ein Auftrag hat genau eine Indikation." |
| **Annahme** | Nicht belegt, aber plausibel | „Angenommen, ein Labor bestellt selten mehr als 20 Aufträge pro Woche." |

Nie eine Vereinfachung oder Annahme als belegten Fakt darstellen.

## Häufige Fallstricke

| Fallstrick | Richtig |
|---|---|
| Den Zulieferer als Dentallabor bezeichnen | Zulieferer für Labore (Halbzeuge) |
| Das Tool als Nachbau eines bestehenden Systems ausgeben | Eigenständiger Übungsbau mit ähnlicher Fachlogik |
| Feature ohne Test „fertig" melden | Definition of Done gilt vollständig |
| Scope wachsen lassen (Auth, Router, Docker-Deploy) | Erst MVP, dann bewusst entscheiden |
| `todo.md` als Projektplan lesen | Es ist eine Technik-Checkliste |
| Echte Firmennamen als Demo-Labore | Fiktive Labore verwenden |
| Regeln in Serializer verstecken | Service ist die einzige Quelle der Regel |
| API-Form im Frontend doppelt definieren | Typen in `frontend/src/types/` spiegeln `api-kontrakt.md` |
| Migrations nicht committen | Migration gehört zum Task |

## Prüfskript

Struktur und Grundzustand prüfen:

```bash
bash .github/skills/demo-projekt/scripts/check-konventionen.sh
```

Das Skript ist read-only: es prüft Dateien, Ordner und optionale Testläufe, ändert nichts.
