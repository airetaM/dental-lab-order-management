---
name: demo-frontend
description: 'Frontend-Konventionen des Demo-Tools: Vue 3 mit Composition API und <script setup>, Pinia-Store, zentraler API-Client, reines CSS mit Tokens, Tests mit Vitest und @vue/test-utils. USE FOR: Komponenten bauen oder ändern, Store und Datenfluss anpassen, API-Aufrufe einbauen, Fehler- und Ladezustände gestalten, CSS/Responsive/A11y, Vitest-Tests schreiben oder reparieren, Frontend-Lint und Build. DO NOT USE FOR: Django-Modelle, Endpunkte oder pytest (demo-backend), API-Formate festlegen (demo-projekt/references/api-kontrakt.md), Projektumfang und Definition of Done allgemein (demo-projekt), Git/CI (demo-git-ci).'
argument-hint: 'Vue-Komponente, Store, Styling oder Vitest-Test im Demo-Frontend'
---

# Frontend – Vue 3, Pinia, CSS, Vitest

## Wann diese Skill verwenden

- Neue Sicht, Komponente oder Interaktion im Demo-Tool
- Store, API-Client, Lade-/Fehlerzustände
- CSS, Responsive, Barrierefreiheit
- Vitest-Tests, Lint- oder Build-Fehler

**Nicht** hierfür: Backend-Endpunkte und Fachregeln (→ `demo-backend`), Kontrakt ändern (→ `demo-projekt`), CI-Workflow (→ `demo-git-ci`).

## Stack und Setup

`frontend/package.json` (Startwerte):

```json
{
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint ."
  },
  "dependencies": {
    "pinia": "^3.0.0",
    "vue": "^3.5.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^6.0.0",
    "@vue/test-utils": "^2.4.0",
    "eslint": "^9.0.0",
    "eslint-plugin-vue": "^10.0.0",
    "happy-dom": "^18.0.0",
    "vite": "^7.0.0",
    "vitest": "^3.0.0"
  }
}
```

`vite.config.js` – ein File für Build und Tests:

```js
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173 },
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
  },
})
```

**Kein** TypeScript, **kein** Router, **kein** UI-Framework, **kein** axios, **kein** i18n-Paket. Wenn eines davon nötig erscheint: erst Scope prüfen (`demo-projekt`), sonst ablehnen.

## Datenfluss (verbindlich)

```
App.vue
  └─ KennzahlenLeiste / FilterLeiste / AuftragTabelle / AuftragDetail / AuftragFormular
        └─ stores/auftraege.js         (Zustand + Aktionen, keine DOM-Kenntnis)
              └─ api/auftraege.js      (Endpunkte, Query-Bau)
                    └─ api/client.js   (fetch, Fehler-Normalisierung)
```

Regeln:

1. **Kein `fetch` in Komponenten.** Immer über den Store.
2. **Store kennt keine Komponenten.** Keine Refs auf DOM, keine Events.
3. **API-Modul kennt keine UI.** Nur Pfade, Parameter, Datenformen.
4. **Server filtert.** Filter, Suche, Sortierung als Query-Parameter – nicht im Client nachfiltern.
5. **Backend entscheidet über Statusübergänge.** Die UI nutzt `meta.uebergaenge`, um Buttons zu deaktivieren, baut die Logik aber nicht nach.

## API-Client

Ein `anfrage()`-Helper, ein Fehlertyp, eine Basis-URL:

- Basis aus `VITE_API_BASE_URL`, Fallback `http://localhost:8000/api`
- Nicht-OK-Antworten werden zu `ApiFehler { status, message, felder }`
- `felder` enthält DRF-Feldfehler als `{ feldname: "Text mit Leerzeichen getrennt" }`
- `detail` wird zur allgemeinen Meldung; Netzwerkfehler bekommen „Der Server ist nicht erreichbar."
- Kein Retry, kein Timeout-Trick – Demo bleibt ehrlich

Vorlage: [Komponenten- und Datenmuster](./references/komponenten-muster.md#api-client).

## Store (Pinia, Setup-Style)

Ein Store `useAuftraegeStore` mit:

| Teil | Inhalt |
|---|---|
| Zustand | `auftraege`, `gesamt`, `ausgewaehlt`, `kennzahlen`, `meta` |
| Filter | `status` (Array), `verfahren`, `labor`, `suche`, `ordering` |
| Zustand der Anfrage | `laden`, `fehler`, `feldFehler` |
| Aktionen | `ladeAuftraege()`, `ladeDetail(nr)`, `wechsleStatus(nr, status, kommentar)`, `ladeMeta()`, `ladeKennzahlen()`, `zuruecksetzen()` |
| Getter | `hatAuftraege`, `istLeer`, `offeneAnzahl` |

- Jede Aktion setzt `laden` am Anfang und im `finally` zurück.
- Fehler werden **im Store** gesetzt, nicht geworfen – Komponenten rendern nur.
- Nach einem Statuswechsel: Detail neu laden, Liste und Kennzahlen aktualisieren.
- Filteränderung löst `ladeAuftraege()` aus, aber entprellt (300 ms) für die Suche.

## Komponenten

| Komponente | Aufgabe | Props → Events |
|---|---|---|
| `KennzahlenLeiste.vue` | Kopfzahlen | `kennzahlen`, `laden` |
| `FilterLeiste.vue` | Status, Verfahren, Labor, Suche | `filter`, `meta`, `labore` → `filter-geaendert` |
| `AuftragTabelle.vue` | Queue, sortierbar, Tastatur | `auftraege`, `ausgewaehlt` → `auswaehlen`, `sortieren` |
| `StatusBadge.vue` | Status als Text + Farbe | `status`, `anzeige` |
| `AuftragDetail.vue` | Detailpanel, Wechsel-Buttons | `auftrag`, `uebergaenge`, `laden` → `status-wechseln`, `schliessen` |
| `StatusVerlauf.vue` | Ereignisprotokoll | `ereignisse` |
| `AuftragFormular.vue` | Anlage mit Feldfehlern | `meta`, `labore` → `anlegen`, `abbrechen` |

Konventionen:

- `<script setup>` + `defineProps` mit Validierung, `defineEmits` deklariert
- Props rein lesen, nie mutieren; Zustandsänderung über Events
- Deutsche Komponentennamen (PascalCase), Dateiname = Komponentenname
- Keine Logik in Templates, die man testen müsste (Formatierung in `utils/`)
- `v-for` mit stabiler `:key` (`auftragsnummer`)
- Leerer Zustand und Ladezustand sind Pflicht, keine leere Fläche

Vorlagen: [Komponenten- und Datenmuster](./references/komponenten-muster.md).

## CSS

- `styles/tokens.css`: Farben, Abstände, Radien, Schatten, Schriften – **einzige** Quelle für Werte
- `styles/basis.css`: Reset-light, Typografie, Fokus-Stile
- Komponentenstile `<style scoped>`, keine globalen Klassennamen außer Utility-Klassen (`sr-only`, `karte`)
- Statusfarbe **nie allein**: immer Farbe + Text/Badge-Beschriftung
- Responsive: Tabelle ab < 720 px in Karten umbrechen (CSS-Grid) oder horizontal scrollbar mit sichtbarem Hinweis – eine Variante, nicht beides
- `:focus-visible` mit deutlichem Ring, `prefers-reduced-motion` respektieren
- Zahlen und Daten mit `Intl`-Formatierung (`de-DE`), nicht selbst basteln
- Kein `!important`, keine Inline-Styles außer dynamischer Breite

## Barrierefreiheit

- Tabelle mit `<caption class="sr-only">`, `<th scope="col">`
- Filter mit `<label>`, Suche mit `aria-label`, Fehlermeldungen mit `aria-live="polite"`
- Detailpanel: Fokus beim Öffnen setzen, `Escape` schließt, Fokus kehrt zurück
- Buttons sind `<button type="button">`, nicht klickbare `div`s
- Kontrast mindestens 4.5:1 für Text

## Fehler und Rückmeldung

| Situation | UI |
|---|---|
| Liste lädt | Skelett oder Text „Aufträge werden geladen …" |
| Liste leer | „Keine Aufträge für diese Filter." + Filter zurücksetzen |
| Server weg | „Der Server ist nicht erreichbar. Läuft das Backend?" |
| Feldfehler (400) | Meldung am betroffenen Feld, Formular bleibt gefüllt |
| Regelverstoß (400 `detail`) | Banner über dem Formular/Detail |
| Statuswechsel erfolgreich | kurze Bestätigung, Verlauf aktualisiert |

Meldungen auf Deutsch, Handlungsanweisung statt Fehlercode.

## Tests (Vitest)

Prinzip: **Verhalten testen, nicht Markup.** Keine Snapshots, keine CSS-Assertions.

| Test | Prüft |
|---|---|
| `api/auftraege.spec.js` | Query-String wird korrekt gebaut (Filter, Suche, ordering) |
| `stores/auftraege.spec.js` | Laden füllt Liste, Fehler setzt `fehler`, Statuswechsel lädt neu, Filter-Reset |
| `components/StatusBadge.spec.js` | Label und `data-status` |
| `components/AuftragTabelle.spec.js` | Zeilen, Auswahl-Event, Leerzustand |
| `components/AuftragFormular.spec.js` | Feldfehler sichtbar, bei `laden` wird kein zweites Event gesendet |
| `utils/datum.spec.js` | Formatierung, ungültiger Wert |

Muster:

- `setActivePinia(createPinia())` in `beforeEach`
- API-Modul mocken: `vi.mock('@/api/auftraege.js')`
- Nach Promise-Auflösung `await flushPromises()`
- `mount` mit `global: { stubs: { StatusBadge: true } }`, wenn nur die Tabelle interessiert
- Ein Test pro Regel/Verhalten, Testname auf Deutsch beschreibt das Verhalten

## Definition of Done (Frontend)

- [ ] Laden, Leer, Fehler und Erfolg sichtbar umgesetzt
- [ ] Keine API-Logik in Komponenten
- [ ] Alles über Tokens gestylt, responsiv geprüft (375 px und 1280 px)
- [ ] Tastaturbedienung und Fokus sichtbar
- [ ] Neue Logik hat einen Vitest-Test; `npm run test` grün
- [ ] `npm run build` und `npm run lint` grün
- [ ] Kontrakt eingehalten (Felder exakt wie in `api-kontrakt.md`)

## Fallstricke

| Fallstrick | Richtig |
|---|---|
| Im Client filtern | Query-Parameter an die API |
| Übergangslogik im Frontend | `meta.uebergaenge` vom Backend |
| Statuslabels doppelt pflegen | `status_anzeige` aus der API |
| `fetch` in drei Komponenten | Zentraler Client |
| Fehler nur in die Konsole | Sichtbare Meldung im UI |
| Farben hartkodiert | `tokens.css` |
| `props` mutieren | Events zum Store |
| Vite-Proxy statt `VITE_API_BASE_URL` | Eine Quelle, dokumentiert |
| Snapshot-Tests als Abdeckung | Gezielte Verhaltens-Assertions |
| `JSON.parse` ohne Fehlerbehandlung | Client normalisiert Fehlerkörper |
