# API-Kontrakt – Frontend ↔ Backend

Der Kontrakt ist die **einzige** Wahrheit für beide Seiten. Änderungen hier zuerst, dann Code, dann Tests, dann `doku/api.md`.

## Grundsätze

- Basis: `http://localhost:8000/api/` (Frontend nutzt `VITE_API_BASE_URL`, im Betrieb `/api`)
- JSON, `Content-Type: application/json`, Feldnamen `snake_case`
- Datum `YYYY-MM-DD`, Zeitstempel ISO 8601 mit Zeitzone
- Paginierung: `PageNumberPagination`, `page_size = 20`, Antwort mit `count`, `next`, `previous`, `results`
- Filter und Sortierung **serverseitig** über Query-Parameter
- Fehler im **DRF-Standardformat**, keine eigene Hülle
- Keine Versionierung im Pfad (Demo); produktiv wäre `/api/v1/` oder Header-Versionierung

## Endpunkte

| Methode | Pfad | Zweck |
|---|---|---|
| `GET` | `/api/auftraege/` | Liste mit Filter, Suche, Sortierung, Paginierung |
| `POST` | `/api/auftraege/` | Auftrag anlegen (Nummer serverseitig) |
| `GET` | `/api/auftraege/{auftragsnummer}/` | Detail inkl. `ereignisse` |
| `PATCH` | `/api/auftraege/{auftragsnummer}/` | Kopfdaten ändern (nicht `status`, nicht `auftragsnummer`) |
| `POST` | `/api/auftraege/{auftragsnummer}/status/` | Statuswechsel |
| `GET` | `/api/auftraege/{auftragsnummer}/ereignisse/` | Ereignisprotokoll (read-only) |
| `GET` | `/api/labore/` | Labore (Auswahlliste, nur aktive per `?aktiv=true`) |
| `GET` | `/api/kennzahlen/` | Aggregate für Kopfzeile |
| `GET` | `/api/meta/` | Choices für Formulare (Indikation, Material, Verfahren, Status) |

Lookup ist die **Auftragsnummer**, nicht die ID: `lookup_field = "auftragsnummer"`.

## Auftrag (Antwort)

```json
{
  "auftragsnummer": "AU-2026-0042",
  "labor": { "id": 1, "name": "Zahntechnik Bergmann", "kundennummer": "L-1001" },
  "indikation": "teleskop",
  "indikation_anzeige": "Teleskop (Kombitechnik)",
  "material": "cocr_hybrid",
  "material_anzeige": "CoCr Hybrid",
  "verfahren": "hybrid",
  "verfahren_anzeige": "Hybrid (SLM + Nachfräsen)",
  "stl_mundsituation": "scan_36-37.stl",
  "stl_konstruktion": "konstruktion_v2.stl",
  "zahnhilfe": "36, 37",
  "angulation_grad": null,
  "prioritaet": "express",
  "wunschtermin": "2026-12-19",
  "status": "in_fertigung",
  "status_anzeige": "In Fertigung",
  "kommentar": "Eilt wegen Probetermin.",
  "erstellt_am": "2026-12-10T09:15:00+01:00",
  "geaendert_am": "2026-12-12T08:02:00+01:00",
  "ereignisse": [
    {
      "von_status": null,
      "nach_status": "eingegangen",
      "kommentar": "Auftrag angelegt",
      "erstellt_am": "2026-12-10T09:15:00+01:00"
    },
    {
      "von_status": "eingegangen",
      "nach_status": "geprueft",
      "kommentar": "Daten plausibel",
      "erstellt_am": "2026-12-11T10:00:00+01:00"
    }
  ]
}
```

Regeln: `*_anzeige` sind **read-only** Zusatzfelder für die UI (Labels nicht im Frontend duplizieren). `ereignisse` nur im Detail, nicht in der Liste (Performance).

## Auftrag anlegen (Anfrage)

```json
{
  "labor": 1,
  "indikation": "teleskop",
  "material": "cocr_hybrid",
  "verfahren": "hybrid",
  "stl_mundsituation": "scan_36-37.stl",
  "stl_konstruktion": "konstruktion_v2.stl",
  "zahnhilfe": "36, 37",
  "prioritaet": "normal",
  "wunschtermin": "2026-12-19",
  "kommentar": ""
}
```

Antwort `201` mit vollständigem Auftrag. `auftragsnummer`, `status`, `erstellt_am`, `geaendert_am` werden ignoriert, wenn mitgeschickt.

## Filter, Suche, Sortierung

`GET /api/auftraege/?status=geprueft,in_fertigung&verfahren=hybrid&labor=1&prioritaet=express&suche=36&ordering=wunschtermin`

| Parameter | Bedeutung |
|---|---|
| `status` | Komma-getrennt, Mehrfachauswahl |
| `verfahren`, `material`, `indikation`, `prioritaet` | je ein Wert |
| `labor` | ID |
| `suche` | `icontains` über `auftragsnummer`, `zahnhilfe`, `labor__name` |
| `ueberfaellig` | `true` → offen und `wunschtermin < heute` |
| `ordering` | Whitelist: `wunschtermin`, `-wunschtermin`, `erstellt_am`, `-erstellt_am`, `prioritaet` |

Unbekannte Parameter werden **ignoriert**, ungültige Werte (z. B. `status=quatsch`) ergeben `400` mit Feldfehler.

## Statuswechsel

`POST /api/auftraege/AU-2026-0042/status/`

```json
{ "status": "nacharbeit", "kommentar": "SLM fertig, geht ins Glühen" }
```

- `200` mit aktualisiertem Auftrag inkl. neuem Ereignis
- `400` bei nicht erlaubtem Übergang, fehlendem Stornogrund oder Endzustand
- `404` bei unbekannter Nummer
- `kommentar` max. 200 Zeichen

Fehlerbeispiel:

```json
{ "detail": "Von in_fertigung ist kein Wechsel nach abgeschlossen möglich." }
```

## Kennzahlen

```json
{
  "offen_je_status": { "eingegangen": 4, "geprueft": 3, "in_fertigung": 2, "nacharbeit": 1, "versandt": 1 },
  "offen_gesamt": 11,
  "express_anteil": 0.27,
  "ueberfaellig": 1,
  "durchlaufzeit_tage": 6.4
}
```

`durchlaufzeit_tage` ist `null`, solange kein Auftrag abgeschlossen ist.

## Meta

```json
{
  "indikationen": [ { "wert": "krone", "anzeige": "Krone" } ],
  "materialien": [ { "wert": "zirkon_ml", "anzeige": "Zirkon ML" } ],
  "verfahren": [ { "wert": "fraesen", "anzeige": "Fräsen" } ],
  "status": [ { "wert": "eingegangen", "anzeige": "Eingegangen" } ],
  "uebergaenge": { "eingegangen": ["geprueft", "storniert"] }
}
```

`uebergaenge` kommt aus dem Backend, damit die UI Buttons korrekt deaktiviert – die Übergangslogik wird **nicht** im Frontend nachgebaut.

## Fehlerformat (DRF-Standard)

| Fall | Status | Körper |
|---|---|---|
| Feldfehler | `400` | `{ "stl_mundsituation": ["Teleskoparbeiten benötigen die STL der Mundsituation – das Primärteil wird daraus berechnet."] }` |
| Regelverstoß ohne Feld | `400` | `{ "detail": "…" }` |
| Nicht gefunden | `404` | `{ "detail": "Nicht gefunden." }` |
| Falsche Methode | `405` | `{ "detail": "Methode \"DELETE\" nicht erlaubt." }` |
| Serverfehler | `500` | `{ "detail": "…" }` (Details nur im Log) |

Das Frontend normalisiert beides in `{ status, message, felder }`.

## Änderungsprozess

1. Diese Datei anpassen (Endpunkt, Felder, Fehlerfälle).
2. Backend: Serializer/View/Service + Test.
3. Frontend: API-Client/Store/Test.
4. `doku/api.md` nachziehen.
5. Beides in **einem** PR, sonst ist der Kontrakt kurzzeitig gebrochen.

## Vertragstests

- Backend: `test_api.py` prüft Felder, Statuscodes, Fehlertexte, Paginierung, Filter.
- Frontend: Vitest mockt **genau diese** Formen; weicht ein Mock ab, ist der Test falsch, nicht der Kontrakt.
- Kein Snapshot-Test der API-Antwort (zu brüchig) – gezielte Feld-Assertions.
