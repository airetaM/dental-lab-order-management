# Demo-Ablauf – 5 Minuten

Ziel: drei Geschichten zeigen, nicht das ganze Tool. Jede Geschichte beantwortet eine Frage: Was ist die Domäne, wo sitzt die Fachlogik, wie ist Qualität abgesichert?

## Vorbereitung

### Am Tag vorher

- [ ] `podman machine start`, dann `podman compose up -d db`
- [ ] `python manage.py seed_demo --reset` – 12 Aufträge, alle Status vorhanden
- [ ] `pytest -q` und `npm run test` einmal grün laufen lassen
- [ ] Actions-Seite geöffnet: beide Checks grün
- [ ] Screenshot/GIF des Ablaufs als Fallback erstellt
- [ ] Demo einmal komplett in 5 Minuten durchgespielt (Timer)

### 15 Minuten vorher

- [ ] Backend läuft (`runserver 8000`), Frontend läuft (`npm run dev`)
- [ ] Browser: Queue sichtbar, Zoom 110 %, Lesezeichenleiste aus, Benachrichtigungen aus
- [ ] Terminal: Schriftgröße 16, Verlauf leer, Arbeitsverzeichnis `backend/`
- [ ] Zweiter Tab: GitHub Actions
- [ ] Keine echten Namen in Daten oder Fenstern

## Minutenplan

| Zeit | Zeigen | Sagen | Beweist |
|---|---|---|---|
| 0:00–0:40 | Repo-README, dann Queue | „Ein Ausschnitt aus der Auftragsabwicklung: Labore bestellen Halbzeuge, ich führe den Auftrag durch die Fertigung. Vue 3 mit TypeScript und Pinia im Frontend, axios gegen eine DRF-API auf PostgreSQL, Tests mit Vitest und pytest, CI über GitHub Actions." | Überblick, Stack, Domäne |
| 0:40–1:40 | Filter setzen: Status „Geprüft", Suche „36", Sortierung Wunschtermin | „Filter und Suche laufen über Query-Parameter, nicht im Browser – im Netzwerk-Tab sieht man die Anfrage. Die Statuslabels kommen aus der API, damit ich sie nicht doppelt pflege." | REST, serverseitige Abfragen, State-Management |
| 1:40–2:40 | Auftrag öffnen → „In Fertigung" → Verlauf zeigt neues Ereignis → in der Konsole die Logzeile | „Jeder Wechsel wird transaktional geprüft und als Ereignis gespeichert – das ist die Andeutung von Rückverfolgbarkeit, wie sie in der Branche gefordert ist. Die Logzeile daneben ist das, was der Support später liest." | Fachlogik, Transaktion, Logging/Support |
| 2:40–3:30 | Neues Formular: Teleskop + Hybrid, Mundsituation leer → absenden → Feldfehler | „Die Regel sitzt im Backend: Teleskoparbeiten brauchen die Mundsituation, weil das Primärteil daraus berechnet wird. Das Frontend zeigt nur die Meldung an." | Domänenwissen, Validierung, Fehlerbehandlung |
| 3:30–4:00 | Verbotenen Übergang per `curl` versuchen → 400 | „Die UI deaktiviert solche Buttons, aber die Wahrheit liegt im Backend – hier der Beweis." | API-Verständnis, HTTP-Statuscodes |
| 4:00–4:40 | Terminal `pytest -q`, dann Actions-Tab | „Jede Regel hat einen Test, der ohne sie fehlschlägt. Die Pipeline prüft Lint, Migrationsstand und Tests gegen einen echten Postgres-Service." | Tests, CI, Migrationsdisziplin |
| 4:40–5:00 | Kennzahlenleiste | „Die Zahlen sind ein Datenbank-Aggregat, kein Client-Zähler. Das war der Durchstich: Anmeldung, Oberfläche, API, Regel, Datenbank, Test, Pipeline. Bewusst nicht drin: Rollen, Upload, Worker." | Aggregation, sauberer Abschluss mit Grenzen |" | Aggregation, sauberer Abschluss mit Grenzen |

## Drei Geschichten, drei Sätze

1. **Queue**: „Aufträge filtern, ohne die Datenbank zu verlassen."
2. **Regel**: „Fachwissen ist Code und Test, nicht Kommentar."
3. **Nachweis**: „Alles, was behauptet wird, ist im Repo oder im Terminal sichtbar."

## Befehle für die Demo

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

## 3-Minuten-Version (wenn die Zeit kürzer ist)

1. Queue mit einem Filter (40 s)
2. Detail mit Statuswechsel und Ereignis (60 s)
3. Formularfehler bei Teleskop ohne Scan (40 s)
4. `pytest -q` und ein Satz zur Pipeline (40 s)

Alles andere weglassen. **Nicht** mehrere Filter, **nicht** alle Status, **nicht** die Kennzahlen erklären.

## Was nicht gezeigt wird

- Kein Live-Coding
- Keine Datei-Diffs im Editor (zu klein, zu langsam)
- Kein Durchklicken aller 12 Aufträge
- Keine Erklärung des gesamten Repos
- Keine Entschuldigungen für fehlende Features – Grenzen sachlich nennen

## Wenn etwas klemmt

| Problem | Reaktion |
|---|---|
| Backend nicht erreichbar | „Ich starte das Backend kurz neu" – ruhig, sichtbar, einmal |
| Daten sehen falsch aus | `seed_demo --reset`, Demo neu starten |
| Test rot | „Der Test zeigt gerade genau das, was er soll" – nur wenn es stimmt, sonst abbrechen und Fallback-GIF nutzen |
| Zeit überschritten | Bei 4:30 auf die Kennzahlen verzichten und mit dem Satz zu den Grenzen schließen |

## Ein- und Ausstieg

**Einstieg:** „Ich habe ein kleines Tool gebaut, das den Weg eines Auftrags vom Labor bis in die Fertigung zeigt – mit Anmeldung, Frontend, API, Fachregel, Datenbank, Test und Pipeline in einem Durchstich."

**Ausstieg:** „Der Durchstich ist vollständig: Anmeldung, Oberfläche, API, Fachregel, Datenbank, Test, Pipeline. Als Nächstes kämen Rollen und ein Upload mit Prüfsumme."

## Nachbereitung

- [ ] Notieren, an welcher Station nachgefragt wurde
- [ ] Notieren, was zu lang war
- [ ] Nächste Probe mit Timer, ohne Notizen
