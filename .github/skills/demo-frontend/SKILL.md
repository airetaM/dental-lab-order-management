---
name: demo-frontend
description: 'Frontend-Konventionen des Demo-Tools: Vue 3 mit Composition API und <script setup lang="ts">, TypeScript (strict), Pinia-Store, axios mit zentralem API-Client und typisierten Endpunkten, reines CSS mit Tokens, Tests mit Vitest und @vue/test-utils. USE FOR: Komponenten bauen oder ändern, Typen für API-Daten pflegen, Store und Datenfluss anpassen, axios-Aufrufe einbauen, Fehler- und Ladezustände gestalten, CSS/Responsive/A11y, Vitest-Tests schreiben oder reparieren, Typprüfung (vue-tsc), Frontend-Lint und Build. DO NOT USE FOR: Django-Modelle, Endpunkte oder pytest (demo-backend), API-Formate festlegen (PLAN.md), Projektumfang und Definition of Done allgemein (PLAN.md), Git/CI (demo-git-ci).'
argument-hint: 'Vue-Komponente, Store, Styling oder Vitest-Test im Demo-Frontend'
---

# Frontend – Vue 3 mit TypeScript, Pinia, axios, CSS, Vitest

## Wann diese Skill verwenden

- Neue Sicht, Komponente oder Interaktion im Demo-Tool
- Typen für API-Daten pflegen (`src/types/`)
- Store, API-Client, Lade-/Fehlerzustände
- CSS, Responsive, Barrierefreiheit
- Vitest-Tests, Typprüfung, Lint- oder Build-Fehler

**Nicht** hierfür: Backend-Endpunkte und Fachregeln (→ `demo-backend`), Plan ändern (→ `PLAN.md`), CI-Workflow (→ `demo-git-ci`).

## Stack und Setup

`frontend/package.json` (Startwerte):

```json
{
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vue-tsc --noEmit && vite build",
    "type-check": "vue-tsc --noEmit",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint ."
  },
  "dependencies": {
    "axios": "^1.7.0",
    "pinia": "^3.0.0",
    "vue": "^3.5.0"
  },
  "devDependencies": {
    "@eslint/js": "^9.0.0",
    "@types/node": "^22.0.0",
    "@vitejs/plugin-vue": "^6.0.0",
    "@vue/test-utils": "^2.4.0",
    "eslint": "^9.0.0",
    "eslint-plugin-vue": "^10.0.0",
    "happy-dom": "^18.0.0",
    "typescript": "^5.7.0",
    "typescript-eslint": "^8.0.0",
    "vite": "^7.0.0",
    "vitest": "^3.0.0",
    "vue-tsc": "^2.2.0"
  }
}
```

`tsconfig.json` – strict, Pfad-Alias, kein Emit (Vite baut):

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "verbatimModuleSyntax": true,
    "jsx": "preserve",
    "types": ["vite/client"],
    "baseUrl": ".",
    "paths": { "@/*": ["./src/*"] },
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue", "vite.config.ts"],
  "exclude": ["node_modules", "dist"]
}
```

`src/env.d.ts` – Typen für `.vue`-Importe und Env:

```ts
/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const komponente: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default komponente
}

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
}
```

`vite.config.ts` – ein File für Build und Tests:

```ts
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
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

`eslint.config.js` – Flat Config, TypeScript und Vue in einer Datei:

```js
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  { ignores: ['dist/**', 'coverage/**'] },
)
```

**Kein** Router, **kein** UI-Component-Framework, **kein** i18n-Paket. `axios` ist gesetzt – kein `fetch` in Anwendungscode. Wenn eines der Verbote nötig erscheint: erst `PLAN.md` prüfen, sonst ablehnen.

## Typen

`src/types/` ist die **einzige** Stelle, an der API-Formen als Typ stehen. Sie spiegeln die Antworten des Backends.

```ts
// src/types/auftraege.ts
export type Status = 'eingegangen' | 'geprueft' | 'in_fertigung' | 'nacharbeit' | 'versandt' | 'abgeschlossen' | 'storniert'

export interface Wahl { wert: string; anzeige: string }

export interface LaborKurz { id: number; name: string; kundennummer: string }

export interface StatusEreignis {
  von_status: Status | null
  nach_status: Status
  kommentar: string
  erstellt_am: string
}

export interface Auftrag {
  auftragsnummer: string
  labor: LaborKurz
  indikation: string
  indikation_anzeige: string
  material: string
  material_anzeige: string
  verfahren: string
  verfahren_anzeige: string
  stl_mundsituation: string
  stl_konstruktion: string
  zahnhilfe: string
  angulation_grad: number | null
  prioritaet: 'normal' | 'express'
  wunschtermin: string
  status: Status
  status_anzeige: string
  kommentar: string
  erstellt_am: string
  geaendert_am: string
  ereignisse?: StatusEreignis[]
}

export interface AuftragFilter {
  status: Status[]
  verfahren: string
  material?: string
  indikation?: string
  prioritaet?: string
  labor: string
  suche: string
  ordering: string
}

export interface Paginiert<T> { count: number; next: string | null; previous: string | null; results: T[] }

export interface Kennzahlen {
  offen_je_status: Record<string, number>
  offen_gesamt: number
  express_anteil: number
  ueberfaellig: number
  durchlaufzeit_tage: number | null
}

export interface Meta {
  indikationen: Wahl[]
  materialien: Wahl[]
  verfahren: Wahl[]
  status: Wahl[]
  uebergaenge: Record<string, string[]>
}
```

Regeln: `type` für Unionen, `interface` für Objekte; `import type` verwenden (`verbatimModuleSyntax`); keine `any`, im Zweifel `unknown` plus Prüfung; keine Typen in Komponenten duplizieren.

## Datenfluss (verbindlich)

```
App.vue
  ├─ AnmeldeAnsicht.vue               (nur wenn keine Sitzung)
  └─ KennzahlenLeiste / FilterLeiste / AuftragTabelle / AuftragDetail / AuftragFormular
        └─ stores/auftraege.ts        (Zustand + Aktionen, keine DOM-Kenntnis)
        └─ stores/sitzung.ts          (Token + angemeldeter Nutzer)
              └─ api/auftraege.ts     (Endpunkte, Query-Bau, typisierte Rückgaben)
              └─ api/auth.ts          (registrieren, anmelden, abmelden, ich)
                    └─ api/client.ts  (axios-Instanz, Token-Header, Fehler-Normalisierung)
                          └─ types/   (API-Formen)
```

Regeln:

1. **Kein `axios`/`fetch` in Komponenten.** Immer über den Store.
2. **Store kennt keine Komponenten.** Keine Refs auf DOM, keine Events.
3. **API-Modul kennt keine UI.** Nur Pfade, Parameter, typisierte Datenformen.
4. **Server filtert.** Filter, Suche, Sortierung als Query-Parameter – nicht im Client nachfiltern.
5. **Backend entscheidet über Statusübergänge.** Die UI nutzt `meta.uebergaenge`, um Buttons zu deaktivieren, baut die Logik aber nicht nach.
6. **Antworttypen kommen aus `types/`**, nicht aus `any` und nicht aus dem Store abgeleitet.
7. **Sitzung entscheidet, was gerendert wird.** `App.vue` zeigt `AnmeldeAnsicht` oder die Queue – kein Router nötig.

## Anmeldung

Ein Sitzungs-Store, ein Token, keine Rollen.

| Teil | Inhalt |
|---|---|
| Token | `localStorage` unter `laborqueue.token`; beim Start lesen, bei `401` löschen |
| Client | Request-Interceptor setzt `Authorization: Token <token>`; Response-Interceptor leitet `401` an den Sitzungs-Store |
| Store | `stores/sitzung.ts`: `benutzer`, `token`, `laden`, `fehler`, `angemeldet` (Getter), `anmelden()`, `registrieren()`, `abmelden()`, `ladeSitzung()` |
| Ansicht | `AnmeldeAnsicht.vue`: Modus „Anmelden" / „Registrieren" umschaltbar, Feldfehler aus der API am Feld |
| **Demo-Button** | „Demo-Zugang verwenden" – trägt Benutzername und Passwort aus `src/config.ts` ein und ruft `anmelden()` direkt auf |

Regeln:

- Zugangsdaten des Testkontos stehen **nur** in `src/config.ts` (`DEMO_ZUGANG`), nie in Komponenten verstreut.
- Der Demo-Button füllt die Felder sichtbar, bevor er anmeldet – so sieht man in der Demo, was passiert.
- Nach `anmelden()`: Sitzung setzen, `ladeAuftraege()` und `ladeKennzahlen()` starten.
- `abmelden()`: Endpunkt aufrufen, Token lokal löschen, Stores zurücksetzen.
- Fehler beim Anmelden (401) heißen „Benutzername oder Passwort ist falsch." – nicht „Unauthorized".
- Kein Token in `console.log`, keine Zugangsdaten in Fehlermeldungen.
- Rate-Limiting, „Passwort vergessen", E-Mail-Bestätigung: nicht im Umfang.

## API-Client (axios)

Eine `axios`-Instanz, ein Fehlertyp, eine Basis-URL:

- Basis aus `VITE_API_BASE_URL`, Fallback `http://localhost:8000/api`, Timeout 10 s
- Request-Interceptor setzt `Authorization: Token <token>`, wenn ein Token gespeichert ist
- `anfrage<T>()` ist der einzige Exportweg: `axios`-Fehler werden zu `ApiFehler { status, message, felder }`
- `felder` enthält DRF-Feldfehler als `{ feldname: "Text mit Leerzeichen getrennt" }`
- `detail` wird zur allgemeinen Meldung; Netzwerkfehler bekommen „Der Server ist nicht erreichbar."
- `401` → Token verwerfen und Sitzung beenden; **kein** Retry, keine automatische Wiederholung
- Interceptor **nur** für Header und `401` – keine Fehlerlogik verstecken

Vorlage: [Komponenten- und Datenmuster](./references/komponenten-muster.md#api-client).

## Store (Pinia, Setup-Style)

Ein Store `useAuftraegeStore` mit typisiertem Zustand:

| Teil | Typ / Inhalt |
|---|---|
| Zustand | `auftraege: Ref<Auftrag[]>`, `gesamt: Ref<number>`, `ausgewaehlt: Ref<Auftrag \| null>`, `kennzahlen: Ref<Kennzahlen \| null>`, `meta: Ref<Meta \| null>` |
| Filter | `status: Status[]`, `verfahren`, `labor`, `suche`, `ordering` (als `reactive<AuftragFilter>`) |
| Zustand der Anfrage | `laden: Ref<boolean>`, `fehler: Ref<string>`, `feldFehler: Ref<Record<string, string>>` |
| Aktionen | `ladeAuftraege()`, `ladeDetail(nr: string)`, `wechsleStatus(...)`, `ladeMeta()`, `ladeKennzahlen()`, `zuruecksetzen()` |
| Getter | `hatAuftraege`, `istLeer`, `offeneAnzahl` |

- Jede Aktion setzt `laden` am Anfang und im `finally` zurück.
- Fehler werden **im Store** gesetzt, nicht geworfen – Komponenten rendern nur.
- `catch (e: unknown)` und dann `fehlerUebernehmen(e)`; kein `catch (e: any)`.
- Nach einem Statuswechsel: Detail neu laden, Liste und Kennzahlen aktualisieren.
- Filteränderung löst `ladeAuftraege()` aus, aber entprellt (300 ms) für die Suche.

## Komponenten

| Komponente | Aufgabe | Props → Events |
|---|---|---|
| `AnmeldeAnsicht.vue` | Anmelden/Registrieren, Demo-Button | – → `angemeldet` (intern über Store) |
| `KennzahlenLeiste.vue` | Kopfzahlen | `kennzahlen`, `laden` |
| `FilterLeiste.vue` | Status, Verfahren, Labor, Suche | `filter`, `meta`, `labore` → `filter-geaendert` |
| `AuftragTabelle.vue` | Queue, sortierbar, Tastatur | `auftraege`, `ausgewaehlt` → `auswaehlen`, `sortieren` |
| `StatusBadge.vue` | Status als Text + Farbe | `status`, `anzeige` |
| `AuftragDetail.vue` | Detailpanel, Wechsel-Buttons | `auftrag`, `uebergaenge`, `laden` → `status-wechseln`, `schliessen` |
| `StatusVerlauf.vue` | Ereignisprotokoll | `ereignisse` |
| `AuftragFormular.vue` | Anlage mit Feldfehlern | `meta`, `labore` → `anlegen`, `abbrechen` |

Konventionen:

- `<script setup lang="ts">` – **immer** mit `lang="ts"`
- Props und Events als Typen: `defineProps<{ ... }>()` bzw. `defineEmits<{ auswaehlen: [nr: string] }>()`; `withDefaults` für optionale Werte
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
| `api/auftraege.spec.ts` | Query-String wird korrekt gebaut (Filter, Suche, ordering) |
| `api/client.spec.ts` | `axios`-Fehler wird zu `ApiFehler` mit `felder`; Netzwerkfehler ergibt Status 0; Token landet im Header |
| `stores/sitzung.spec.ts` | Anmelden setzt Token und Nutzer, Abmelden räumt auf, 401 setzt die Sitzung zurück |
| `stores/auftraege.spec.ts` | Laden füllt Liste, Fehler setzt `fehler`, Statuswechsel lädt neu, Filter-Reset |
| `components/AnmeldeAnsicht.spec.ts` | Demo-Button füllt beide Felder und löst genau einen Anmeldeversuch aus |
| `components/StatusBadge.spec.ts` | Label und `data-status` |
| `components/AuftragTabelle.spec.ts` | Zeilen, Auswahl-Event, Leerzustand |
| `components/AuftragFormular.spec.ts` | Feldfehler sichtbar, bei `laden` wird kein zweites Event gesendet |
| `utils/datum.spec.ts` | Formatierung, ungültiger Wert |

Muster:

- `setActivePinia(createPinia())` in `beforeEach`
- API-Modul mocken: `vi.mock('@/api/auftraege')`, dann `vi.mocked(api.ladeAuftraege).mockResolvedValue(...)` – typisiert, kein Cast auf `any`
- `axios` nur im Client-Test mocken (`vi.mock('axios')`), nie in Komponententests
- Nach Promise-Auflösung `await flushPromises()`
- `mount` mit `global: { stubs: { StatusBadge: true } }`, wenn nur die Tabelle interessiert
- Testdaten über eine Factory (`macheAuftrag(teil?: Partial<Auftrag>): Auftrag`), damit neue Pflichtfelder nur an einer Stelle nachgezogen werden
- Ein Test pro Regel/Verhalten, Testname auf Deutsch beschreibt das Verhalten

## Definition of Done (Frontend)

- [ ] Laden, Leer, Fehler und Erfolg sichtbar umgesetzt
- [ ] Ohne Sitzung erscheint die Anmelde-Ansicht, mit Sitzung die Queue
- [ ] Demo-Button trägt die Zugangsdaten sichtbar ein und meldet an
- [ ] Keine API-Logik in Komponenten, kein `axios` außerhalb von `api/`
- [ ] Alle neuen API-Formen als Typ in `types/`, kein `any` im Diff
- [ ] Alles über Tokens gestylt, responsiv geprüft (375 px und 1280 px)
- [ ] Tastaturbedienung und Fokus sichtbar
- [ ] Neue Logik hat einen Vitest-Test; `npm run test` grün
- [ ] `npm run type-check`, `npm run build` und `npm run lint` grün
- [ ] Kontrakt eingehalten (Typen passen zu den API-Antworten)

## Fallstricke

| Fallstrick | Richtig |
|---|---|
| Im Client filtern | Query-Parameter an die API |
| Übergangslogik im Frontend | `meta.uebergaenge` vom Backend |
| Statuslabels doppelt pflegen | `status_anzeige` aus der API |
| `axios` in drei Komponenten | Zentraler Client mit `anfrage<T>()` |
| `any` als Typ für Antworten | Interface in `types/` |
| `ref({})` ohne Typparameter | `ref<Auftrag \| null>(null)` |
| `catch (e)` und `e.message` | `catch (e: unknown)` + `instanceof ApiFehler` |
| Props per `defineProps({...})` ohne Typen | `defineProps<{ ... }>()` |
| Fehler nur in die Konsole | Sichtbare Meldung im UI |
| Farben hartkodiert | `tokens.css` |
| `props` mutieren | Events zum Store |
| Vite-Proxy statt `VITE_API_BASE_URL` | Eine Quelle, dokumentiert |
| Snapshot-Tests als Abdeckung | Gezielte Verhaltens-Assertions |
| Fehlerkörper ungeprüft weitergeben | Client normalisiert `axios`-Fehler |
| `axios` global konfigurieren | Instanz im Client-Modul |
| Token in Komponenten halten | Token im Sitzungs-Store, Header im Client |
| Zugangsdaten mehrfach im Code | Nur `DEMO_ZUGANG` in `src/config.ts` |
| Bei `401` einfach weiterlaufen | Token löschen, Anmelde-Ansicht zeigen |
