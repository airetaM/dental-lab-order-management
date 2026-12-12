# Domäne: Labor-Auftrag & Fertigungsqueue

Fachmodell des Demo-Tools. Grundlage: allgemeines Branchenwissen zu Dentaltechnik, CAD/CAM-Fertigung und Medizinprodukte-Regulatorik.

## Fachlicher Hintergrund

- Der **Zulieferer** (Industrie) fertigt für Dentallabore, nicht für Praxen und nicht für Patienten. Geliefert werden **Halbzeuge**: Gerüste, Primär-/Sekundärteile, Abutments, Stege.
- Das Labor konstruiert in einer CAD-Software, schickt die Daten, der Zulieferer fertigt (Fräsen, SLM, Hybrid), das Labor veredelt und ist rechtlicher Hersteller.
- **Zwei getrennte Datensätze:** die *Mundsituation* (Scan) und die *Konstruktion* (Design). Bei Teleskoparbeiten (Kombitechnik) wird das Primärteil aus beiden berechnet – deshalb sind dort **beide** Dateien Pflicht.
- Der Datenaustausch läuft über eine **Auftragsplattform**: Upload der Dateien, Zuordnung zum Auftrag, Statusverfolgung.
- Der Auftragsdurchlauf ist **rückverfolgbar** zu dokumentieren (MDR/ISO 13485) – Freigaben und Änderungen müssen nachvollziehbar sein.

**Einordnung (Demo):** Das Tool bildet die *Auftragsannahme und Queue* nach, nicht die Fertigung. Es gibt keine echten STL-Daten, keine CAM-Berechnung, keine Maschinen.

## Was die Demo abbildet

| Bildet ab | Bildet nicht ab |
|---|---|
| Auftragserfassung durch ein Labor | Login, Konten, Rollen |
| Fachliche Vorprüfung (CAM-Aufbereitung) | Geometrieprüfung von STL-Dateien |
| Queue mit Filter, Priorität, Termin | Maschinenbelegung, Robotik |
| Statuswechsel mit Ereignisprotokoll | Chargen-/Materialrückverfolgung |
| Kennzahlen als DB-Aggregat | Preise, Rechnungen, E-Rechnung |

## Begriffe (richtig verwenden)

| Begriff | Bedeutung im Modell | Häufiger Fehler |
|---|---|---|
| **Labor** | Kunde, bestellt das Halbzeug | „Kunde" ist die Praxis – falsch |
| **Auftrag** | Bestellung eines Labors über eine Arbeit | Nicht mit „Fall"/„Patient" verwechseln |
| **Indikation** | Art der Arbeit: Krone, Brücke, Teleskop, Steg, Abutment, Schiene | „Teleskop" ist bedingt herausnehmbar, nicht festsitzend |
| **Material** | Werkstoff des Halbzeugs (Zirkon, CoCr, Titan, PEEK, PMMA, Gold) | Material ≠ Verfahren |
| **Verfahren** | Fräsen (subtraktiv), SLM (additiv), Hybrid (SLM + Nachfräsen) | Hybrid ist nicht „beides gleichzeitig" |
| **Mundsituation** | Scan der Situation im Mund/Modell | Nicht die Konstruktion |
| **Konstruktion** | Design des Labors aus exocad/3Shape | Enthält bei Teleskop das Primärteil **nicht** |
| **Halbzeug** | Halbfertige Arbeit (Gerüst etc.) | Nicht der Materialblock (Rohling/Blank) |
| **Nacharbeit** | Sintern (Zirkon), Entspannungsglühen (SLM), Ausarbeiten, Polieren | Nicht „Qualitätskontrolle" |
| **Angulation** | Neigung eines Schraubenkanals, bis 28° | Nur bei verschraubten Konstruktionen relevant |
| **Rückverfolgbarkeit** | Jede Änderung ist nachvollziehbar dokumentiert | Wird hier durch das Ereignisprotokoll angedeutet |

## Entitäten

### Labor

| Feld | Typ | Regel |
|---|---|---|
| `id` | int, PK | — |
| `name` | char(120) | eindeutig |
| `kundennummer` | char(12) | eindeutig, Format `L-####` |
| `ort` | char(80) | — |
| `ansprechpartner` | char(120) | optional |
| `aktiv` | bool | Standard `true`; inaktive Labore tauchen nicht in Auswahllisten auf |

Beispieldaten (frei erfunden, bewusst keine echten Firmennamen):
`L-1001 Zahntechnik Bergmann (Bensheim)`, `L-1002 Dentalstudio Rhein-Main (Mainz)`, `L-1003 Labor Kessler & Söhne (Darmstadt)`.

### Auftrag

| Feld | Typ | Regel |
|---|---|---|
| `id` | int, PK | — |
| `auftragsnummer` | char(14) | eindeutig, serverseitig: `AU-{jahr}-{4-stellig}` |
| `labor` | FK → Labor | Pflicht, `PROTECT` |
| `indikation` | Choice | Pflicht, siehe `Indikation` |
| `material` | Choice | Pflicht, siehe `Material` |
| `verfahren` | Choice | Pflicht, siehe `Verfahren` |
| `stl_mundsituation` | char(200) | Dateiname, optional – Pflicht bei Teleskop |
| `stl_konstruktion` | char(200) | Dateiname, Pflicht |
| `zahnhilfe` | char(160) | z. B. „36, 37, 45" – freiwillig |
| `angulation_grad` | int, nullable | 0–28, nur bei verschraubten Arbeiten |
| `prioritaet` | Choice | `normal`, `express` |
| `wunschtermin` | date | nicht in der Vergangenheit |
| `status` | Choice | Start `eingegangen`, nur über Service ändern |
| `kommentar` | text | optional, max. 500 Zeichen |
| `erstellt_am` / `geaendert_am` | datetime | automatisch |

### StatusEreignis

| Feld | Typ | Regel |
|---|---|---|
| `auftrag` | FK → Auftrag | `CASCADE`, `related_name="ereignisse"` |
| `von_status` | Choice | bei Anlage leer |
| `nach_status` | Choice | Pflicht |
| `kommentar` | char(200) | optional |
| `erstellt_am` | datetime | automatisch, nicht änderbar |

Nur anhängen, nie ändern oder löschen (im Admin und in der API read-only). Das ist die Andeutung von Rückverfolgbarkeit.

## Statusmodell

```mermaid
stateDiagram-v2
    [*] --> eingegangen
    eingegangen --> geprueft
    eingegangen --> storniert
    geprueft --> in_fertigung
    geprueft --> storniert
    in_fertigung --> nacharbeit
    in_fertigung --> storniert
    nacharbeit --> versandt
    versandt --> abgeschlossen
    abgeschlossen --> [*]
    storniert --> [*]
```

| Status | Anzeige | Bedeutung |
|---|---|---|
| `eingegangen` | Eingegangen | Auftrag liegt vor, noch nicht geprüft |
| `geprueft` | Geprüft | Daten und Kombination sind plausibel, freigegeben für Fertigung |
| `in_fertigung` | In Fertigung | Fräsen/SLM läuft |
| `nacharbeit` | Nacharbeit | Sintern, Entspannungsglühen, Ausarbeiten, Polieren |
| `versandt` | Versandt | Unterwegs zum Labor |
| `abgeschlossen` | Abgeschlossen | Ende |
| `storniert` | Storniert | Ende, Grund im Kommentar |

Jeder Wechsel erzeugt genau ein `StatusEreignis`. Ein Wechsel, der nicht in der Tabelle steht, wird mit **400** und deutscher Meldung abgelehnt.

## Regeln

Alle Regeln leben in `backend/auftraege/services.py` und werden dort getestet. Die Meldungen sind der Vertrag zur UI.

| # | Regel | Meldung |
|---|---|---|
| **R1** | `stl_konstruktion` ist immer Pflicht | „Die STL der Konstruktion ist erforderlich." |
| **R2** | Bei `indikation = teleskop` ist `stl_mundsituation` Pflicht | „Teleskoparbeiten benötigen die STL der Mundsituation – das Primärteil wird daraus berechnet." |
| **R3** | Material und Verfahren müssen kompatibel sein (Matrix unten) | „{Material} wird nicht im Verfahren {Verfahren} gefertigt. Möglich: …" |
| **R4** | `angulation_grad` nur bei `indikation ∈ {steg, bruecke_verschraubt}` und `0 ≤ Wert ≤ 28` | „Angulierte Kanäle sind bis 28° möglich." |
| **R5** | `wunschtermin` nicht in der Vergangenheit (bei Anlage und Änderung) | „Der Wunschtermin liegt in der Vergangenheit." |
| **R6** | Statuswechsel nur laut Übergangstabelle | „Von {von} ist kein Wechsel nach {nach} möglich." |
| **R7** | `storniert` nur mit Kommentar | „Bitte einen Grund für die Stornierung angeben." |
| **R8** | `abgeschlossen` und `storniert` sind Endzustände | „Der Auftrag ist bereits abgeschlossen." |

`auftragsnummer` wird bei Anlage vergeben und ist unveränderlich (API: read-only).

### Material × Verfahren

| Material | Fräsen | SLM | Hybrid |
|---|---|---|---|
| `zirkon_ml` (Zirkon) | ✅ | ❌ | ❌ |
| `cocr` (CoCr) | ✅ | ✅ | ❌ |
| `cocr_hybrid` (CoCr) | ❌ | ❌ | ✅ |
| `titan` (Titan) | ✅ | ✅ | ❌ |
| `peek` (PEEK) | ✅ | ❌ | ❌ |
| `pmma` (PMMA) | ✅ | ❌ | ❌ |
| `gold` (Gold) | ✅ | ❌ | ❌ |

Die Matrix ist bewusst **strenger** als die Wirklichkeit (Vereinfachung): Sie erzeugt eine testbare Regel und im Gespräch ein ehrliches „vereinfacht, real gibt es mehr Kombinationen".

## Indikationen

`krone`, `bruecke`, `teleskop` (Kombitechnik), `steg`, `bruecke_verschraubt`, `abutment`, `schiene`, `modellguss`.

Nur `steg`, `bruecke_verschraubt` und `abutment` sind implantatgetragen; nur dort ist Angulation sinnvoll.

## Kennzahlen

| Kennzahl | Definition | SQL-Idee |
|---|---|---|
| `offen_je_status` | Anzahl Aufträge je Status, ohne Endzustände | `values("status").annotate(anzahl=Count("id"))` |
| `express_anteil` | Anteil `prioritaet = express` an offenen Aufträgen | `Count` mit `filter=Q(...)` |
| `durchlaufzeit_tage` | Ø (`abgeschlossen.am` − `erstellt_am`) über abgeschlossene Aufträge | `Avg(F("…") - F("…"))` bzw. Python bei kleinen Datenmengen |
| `ueberfaellig` | offene Aufträge mit `wunschtermin < heute` | `filter(wunschtermin__lt=heute).exclude(status__in=ENDZUSTAENDE).count()` |

`ENDZUSTAENDE = {"abgeschlossen", "storniert"}` – zentral definieren, nicht duplizieren.

## Seed-Daten

`python manage.py seed_demo --reset` erzeugt:

- 3 Labore
- 12 Aufträge, verteilt über alle Status
- mindestens 2 Teleskop-Aufträge **mit** Mundsituation (gültig) und einen ohne (als Fehlerfall für die Demo)
- 2 Express-Aufträge, 1 überfälliger Auftrag
- je Auftrag passende Ereignisse bis zum aktuellen Status (Kette, keine Lücken)

Eigenschaften: idempotent mit `--reset`, feste Zufallswerte (fester Seed), keine personenbezogenen Daten.

## Nicht im Modell (bewusst)

Patienten, Praxis, Preise, Rechnungen, Chargen, Maschinen, Dateiuploads, Benutzer, Freigaben, Benachrichtigungen.

## Fallstricke

| Fallstrick | Richtig |
|---|---|
| Labor als „Kunde mit Patienten" modellieren | Kunde ist das Labor, Patienten kommen nicht vor |
| Mundsituation bei allen Indikationen verlangen | Nur Teleskop/Kombitechnik braucht sie zwingend |
| Status direkt im Serializer setzen | Nur über den Service, damit Ereignisse entstehen |
| Angulation als Freitext | Integer 0–28 mit Regel |
| `versandt → abgeschlossen` überspringen | Reihenfolge einhalten |
| Ereignisse editierbar machen | Read-only, nur anhängen |
| Echte Labor-/Firmennamen in Seed-Daten | Fiktive Namen |
