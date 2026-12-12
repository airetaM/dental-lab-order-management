---
name: demo-praesentation
description: 'Demo-Ablauf und Präsentation des Labor-Queue-Tools: Was das Tool zeigt, welche Reihenfolge sich in fünf Minuten erzählen lässt, welche Befehle und Fallbacks bereitstehen, wie man Grenzen benennt. USE FOR: Demo vorführen oder proben, Ablauf und Timing festlegen, Reihenfolge der gezeigten Funktionen wählen, Fallback bei technischen Störungen, Kurzfassung in drei Minuten, README-Demo und Screenshots vorbereiten. DO NOT USE FOR: Code schreiben (demo-frontend, demo-backend), Projektumfang festlegen (PLAN.md), Git und CI (demo-git-ci), Fachbegriffe im Detail (PLAN.md).'
argument-hint: 'Frage zum Demo-Ablauf, Vorführung, Timing oder Fallback'
---

# Demo-Ablauf und Präsentation

Ziel: In wenigen Minuten zeigen, **wie** das Tool gebaut ist – nicht, wie viele Features es hat. Drei Geschichten, ein Durchstich, klare Grenzen.

## Wann diese Skill verwenden

- Vorführung planen, proben oder durchführen
- Reihenfolge und Zeitbudget festlegen
- Fallback vorbereiten, wenn etwas nicht läuft
- Kurzfassung (3 Minuten) oder Langfassung (5 Minuten) wählen
- Screenshots und README-Demo vorbereiten

**Nicht** hierfür: Code ändern (→ `demo-frontend`, `demo-backend`), Umfang festlegen (→ `PLAN.md`), Git und CI (→ `demo-git-ci`).

## Was das Tool zeigt – und was nicht

| Zeigt | Zeigt nicht |
|---|---|
| Eine Idee bis zum lauffähigen Stand bringen | Produktionsreife |
| Vue 3, TypeScript (strict), Composition API, Pinia, axios, eigenes CSS | Tiefe Framework-Erfahrung über dieses Projekt hinaus |
| Django, DRF, PostgreSQL, Migrationen | Betriebserfahrung in einem Team |
| Token-Anmeldung mit Registrierung und Demo-Zugang | Rollen, Rechte, SSO |
| Fachregeln testen (pytest), UI testen (Vitest) | Hohe Testabdeckung einer großen Codebasis |
| Git-Workflow, PR, CI mit Postgres-Service | Mehrjährige Review-Erfahrung |
| Domänenverständnis Dentaltechnik/Fertigung | Fachliche Zertifizierung in der Branche |

Diese Grenzen **aktiv benennen**, bevor jemand fragt. Das wirkt souveräner als jede Übertreibung.

## Der Durchstich als roter Faden

Jede Station der Demo zeigt eine Schicht:

| Station | Schicht | Aussage |
|---|---|---|
| Demo-Zugang | Auth, Token | „Ein Klick auf den Demo-Button, und die Sitzung steht – ohne Tippen." |
| Queue filtern | HTTP/REST, serverseitige Abfrage | „Filter laufen als Query-Parameter, nicht im Browser." |
| Detail öffnen | State-Management, Typen | „Ein Store, ein typisierter API-Client, keine verstreuten Aufrufe." |
| Status wechseln | Fachlogik, Transaktion, Logging | „Die Regel sitzt im Service, jeder Wechsel wird protokolliert." |
| Formular absenden | Validierung | „Fehler kommen vom Backend, die UI zeigt sie am Feld." |
| Kennzahlen ansehen | Datenbank-Aggregat | „Zahlen sind ein Aggregat, kein Client-Zähler." |
| Tests und Pipeline | Qualitätssicherung | „Jede Regel hat einen Test, der ohne sie fehlschlägt." |

## Vorbereitung

### Am Tag vorher

- [ ] `podman machine start`, dann `podman compose up -d db`
- [ ] `python manage.py seed_demo --reset` – alle Status vorhanden
- [ ] `pytest -q` und `npm run test` einmal grün laufen lassen
- [ ] Actions-Seite geöffnet: beide Checks grün
- [ ] Screenshot oder GIF des Ablaufs als Fallback erstellt
- [ ] Ablauf einmal in 5 Minuten durchgespielt (Timer)

### 15 Minuten vorher

- [ ] Backend läuft (`runserver 8000`), Frontend läuft (`npm run dev`)
- [ ] Browser: Queue sichtbar, Zoom 110 %, Lesezeichenleiste aus, Benachrichtigungen aus
- [ ] Terminal: Schriftgröße 16, Verlauf leer, Arbeitsverzeichnis `backend/`
- [ ] Zweiter Tab: GitHub Actions
- [ ] Keine echten Namen in Daten oder Fenstern

## Befehle

```bash
# im Verzeichnis backend/, venv aktiv
python manage.py seed_demo --reset
pytest -q

# verbotener Übergang (Nummer aus der Queue einsetzen)
curl -s -X POST http://localhost:8000/api/auftraege/AU-2026-0001/status/ \
  -H 'Content-Type: application/json' \
  -d '{"status": "abgeschlossen"}'
```

```bash
# im Verzeichnis frontend/
npm run test
```

## Ablauf und Zeitplan

[Minutenplan mit Sprechtexten](./references/ablauf.md)

## Ein- und Ausstieg

**Einstieg:** „Ich habe ein kleines Tool gebaut, das den Weg eines Auftrags vom Labor bis in die Fertigung zeigt – mit Anmeldung, Frontend, API, Fachregel, Datenbank, Test und Pipeline in einem Durchstich."

**Ausstieg:** „Der Durchstich ist vollständig: Anmeldung, Oberfläche, API, Fachregel, Datenbank, Test, Pipeline. Als Nächstes kämen Rollen und ein Upload mit Prüfsumme."

## Fallstricke

| Fallstrick | Warum |
|---|---|
| Das Tool als produktionsreif darstellen | Zwei Nachfragen entlarven das; Grenzen vorher nennen |
| Fachbegriffe raten | Wer die Branche kennt, merkt es sofort. Lieber fragen als falsch verwenden |
| Alle 12 Aufträge durchklicken | Zeitfresser, kein Erkenntnisgewinn |
| Nur Frontend zeigen | Der Durchstich ist der Punkt der Demo |
| Vor lauter Features den Ablauf sprengen | 5 Minuten, drei Geschichten, Ende |
| Code live schreiben | Erklären ja, schreiben nein |

## Technik-Fallback

- **Vorher**: `seed_demo --reset`, Backend und Frontend starten, alle Tabs einmal durchklicken
- **Bereit halten**: Screenshot oder kurzes GIF, `pytest -q`-Ausgabe, Actions-Seite
- **Wenn live etwas hakt**: ruhig benennen („einen Moment, ich starte das Backend neu"), nicht improvisieren
- **Wenn die Daten falsch aussehen**: `seed_demo --reset`, Demo neu starten

## Nachbereitung

- [ ] Notieren, welche Station zu lang war
- [ ] Notieren, an welcher Station nachgefragt wurde
- [ ] Nächste Probe mit Timer, ohne Notizen
