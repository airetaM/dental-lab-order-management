# Komponenten- und Datenmuster

Vorlagen zum Kopieren und Anpassen. Alle Pfade relativ zu `frontend/src/`. Alle Beispiele sind TypeScript (strict) und nutzen axios.

> **Hinweis zur Umbenennung:** Die Beispiele in dieser Datei verwenden teilweise noch die früheren deutschen Bezeichner. Maßgeblich sind die aktuellen Namen im Code: `orders`/`accounts`, `Order`/`Lab`/`StatusEvent`, `stores/orders.ts`/`stores/session.ts`, `api/orders.ts`, `types/orders.ts`, `OrderStatus`/`Priority`, `*_display` und `DEMO_CREDENTIALS`. Die Muster (Schichten, Datenfluss, Fehlerbehandlung) gelten unverändert.

## Typen

`types/orders.ts` (Auszug – die vollständige Liste steht in `demo-frontend/SKILL.md`):

```ts
export type Status =
  | 'eingegangen'
  | 'geprueft'
  | 'in_fertigung'
  | 'nacharbeit'
  | 'versandt'
  | 'abgeschlossen'
  | 'storniert'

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

export interface NeuerAuftrag {
  labor: number
  indikation: string
  material: string
  verfahren: string
  stl_mundsituation: string
  stl_konstruktion: string
  zahnhilfe: string
  prioritaet: 'normal' | 'express'
  wunschtermin: string
  kommentar: string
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

export interface Paginiert<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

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

`types/lab.ts`:

```ts
export interface Labor {
  id: number
  name: string
  kundennummer: string
  ort: string
  ansprechpartner: string
  aktiv: boolean
}
```

`types/auth.ts`:

```ts
export interface Benutzer {
  id: number
  benutzername: string
}

export interface Sitzung {
  token: string
  benutzer: Benutzer
}

export interface AnmeldeDaten {
  benutzername: string
  passwort: string
}
```

Regeln: `type` für Unionen, `interface` für Objekte, `import type` bei reinen Typimporten, kein `any`.

## Demo-Zugang

`config.ts` – einzige Stelle mit den Zugangsdaten des Testkontos. Muss zum `seed_demo`-Command passen.

```ts
export const DEMO_ZUGANG = {
  benutzername: 'demo',
  passwort: 'demo1234',
} as const
```

## API-Client {#api-client}

`api/client.ts`

```ts
import axios, { AxiosError, type AxiosInstance } from 'axios'

const BASIS = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api'
const TOKEN_SCHLUESSEL = 'laborqueue.token'

type FehlerKoerper = Record<string, string[] | string>

export class ApiFehler extends Error {
  readonly status: number
  readonly felder: Record<string, string>

  constructor(status: number, message: string, felder: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiFehler'
    this.status = status
    this.felder = felder
  }
}

export const tokenSpeicher = {
  lies(): string | null {
    return localStorage.getItem(TOKEN_SCHLUESSEL)
  },
  schreibe(token: string): void {
    localStorage.setItem(TOKEN_SCHLUESSEL, token)
  },
  loesche(): void {
    localStorage.removeItem(TOKEN_SCHLUESSEL)
  },
}

/** Wird vom Sitzungs-Store gesetzt, damit ein 401 die Sitzung beenden kann. */
let beiNichtAngemeldet: () => void = () => {}

export function registriereSitzungsende(rueckruf: () => void): void {
  beiNichtAngemeldet = rueckruf
}

const http: AxiosInstance = axios.create({
  baseURL: BASIS,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((konfiguration) => {
  const token = tokenSpeicher.lies()
  if (token) konfiguration.headers.Authorization = `Token ${token}`
  return konfiguration
})

http.interceptors.response.use(
  (antwort) => antwort,
  (fehler: AxiosError) => {
    if (fehler.response?.status === 401) {
      tokenSpeicher.loesche()
      beiNichtAngemeldet()
    }
    return Promise.reject(fehler)
  },
)

export interface AnfrageOptionen {
  methode?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  daten?: unknown
  signal?: AbortSignal
}

export async function anfrage<T>(pfad: string, optionen: AnfrageOptionen = {}): Promise<T> {
  try {
    const { data } = await http.request<T>({
      url: pfad,
      method: optionen.methode ?? 'GET',
      data: optionen.daten,
      signal: optionen.signal,
    })
    return data
  } catch (e: unknown) {
    const fehler = e as AxiosError<FehlerKoerper>
    if (!fehler.response) {
      throw new ApiFehler(0, 'Der Server ist nicht erreichbar. Läuft das Backend?')
    }
    const koerper = fehler.response.data ?? {}
    const felder: Record<string, string> = {}
    for (const [feld, meldungen] of Object.entries(koerper)) {
      if (Array.isArray(meldungen)) felder[feld] = meldungen.join(' ')
    }
    const detail = koerper.detail
    const allgemein = Array.isArray(detail) ? detail.join(' ') : detail
    const standard = fehler.response.status === 401
      ? 'Benutzername oder Passwort ist falsch.'
      : 'Die Anfrage ist fehlgeschlagen.'
    throw new ApiFehler(fehler.response.status, allgemein ?? standard, felder)
  }
}
```

`api/auth.ts`

```ts
import { anfrage } from './client'
import type { AnmeldeDaten, Benutzer, Sitzung } from '@/types/auth'

export const registrieren = (daten: AnmeldeDaten): Promise<Sitzung> =>
  anfrage<Sitzung>('/auth/registrieren/', { methode: 'POST', daten })

export const anmelden = (daten: AnmeldeDaten): Promise<Sitzung> =>
  anfrage<Sitzung>('/auth/anmelden/', { methode: 'POST', daten })

export const abmelden = (): Promise<void> =>
  anfrage<void>('/auth/abmelden/', { methode: 'POST' })

export const ladeIch = (): Promise<{ benutzer: Benutzer }> =>
  anfrage<{ benutzer: Benutzer }>('/auth/ich/')
```

`api/orders.ts`

```ts
import { anfrage } from './client'
import type {
  Auftrag,
  AuftragFilter,
  Kennzahlen,
  Meta,
  NeuerAuftrag,
  Paginiert,
} from '@/types/auftraege'
import type { Labor } from '@/types/labor'

const FILTER_FELDER = ['verfahren', 'material', 'indikation', 'prioritaet', 'labor', 'suche', 'ordering'] as const

export function zuQuery(filter: AuftragFilter): string {
  const p = new URLSearchParams()
  if (filter.status.length) p.set('status', filter.status.join(','))
  for (const feld of FILTER_FELDER) {
    const wert = filter[feld]
    if (wert) p.set(feld, String(wert))
  }
  const query = p.toString()
  return query ? `?${query}` : ''
}

export const ladeAuftraege = (filter: AuftragFilter): Promise<Paginiert<Auftrag>> =>
  anfrage<Paginiert<Auftrag>>(`/auftraege/${zuQuery(filter)}`)

export const ladeAuftrag = (nr: string): Promise<Auftrag> => anfrage<Auftrag>(`/auftraege/${nr}/`)

export const legeAuftragAn = (daten: NeuerAuftrag): Promise<Auftrag> =>
  anfrage<Auftrag>('/auftraege/', { methode: 'POST', daten })

export const wechsleStatus = (nr: string, status: string, kommentar: string): Promise<Auftrag> =>
  anfrage<Auftrag>(`/auftraege/${nr}/status/`, { methode: 'POST', daten: { status, kommentar } })

export const ladeMeta = (): Promise<Meta> => anfrage<Meta>('/meta/')
export const ladeKennzahlen = (): Promise<Kennzahlen> => anfrage<Kennzahlen>('/kennzahlen/')
export const ladeLabore = (): Promise<Paginiert<Labor>> => anfrage<Paginiert<Labor>>('/labore/?aktiv=true')
```

## Store

`stores/orders.ts`

```ts
import { computed, reactive, ref } from 'vue'
import { defineStore } from 'pinia'
import { ApiFehler } from '@/api/client'
import * as api from '@/api/auftraege'
import type {
  Auftrag,
  AuftragFilter,
  Kennzahlen,
  Meta,
  Status,
  Wahl,
} from '@/types/auftraege'
import type { Labor } from '@/types/labor'

const LEERER_FILTER: AuftragFilter = {
  status: [],
  verfahren: '',
  labor: '',
  suche: '',
  ordering: 'wunschtermin',
}

export const useAuftraegeStore = defineStore('auftraege', () => {
  const auftraege = ref<Auftrag[]>([])
  const gesamt = ref(0)
  const ausgewaehlt = ref<Auftrag | null>(null)
  const kennzahlen = ref<Kennzahlen | null>(null)
  const meta = ref<Meta | null>(null)
  const labore = ref<Labor[]>([])
  const filter = reactive<AuftragFilter>({ ...LEERER_FILTER, status: [] })
  const laden = ref(false)
  const fehler = ref('')
  const feldFehler = ref<Record<string, string>>({})

  const hatAuftraege = computed(() => auftraege.value.length > 0)
  const istLeer = computed(() => !laden.value && auftraege.value.length === 0)

  let sucheTimer: ReturnType<typeof setTimeout> | undefined

  function fehlerUebernehmen(e: unknown): void {
    fehler.value = e instanceof ApiFehler ? e.message : 'Unbekannter Fehler.'
    feldFehler.value = e instanceof ApiFehler ? e.felder : {}
  }

  async function ladeAuftraege(): Promise<void> {
    laden.value = true
    fehler.value = ''
    try {
      const antwort = await api.ladeAuftraege(filter)
      auftraege.value = antwort.results
      gesamt.value = antwort.count
    } catch (e: unknown) {
      auftraege.value = []
      gesamt.value = 0
      fehlerUebernehmen(e)
    } finally {
      laden.value = false
    }
  }

  async function ladeDetail(nr: string): Promise<void> {
    fehler.value = ''
    feldFehler.value = {}
    try {
      ausgewaehlt.value = await api.ladeAuftrag(nr)
    } catch (e: unknown) {
      fehlerUebernehmen(e)
    }
  }

  async function wechsleStatus(nr: string, status: Status, kommentar: string): Promise<boolean> {
    feldFehler.value = {}
    try {
      ausgewaehlt.value = await api.wechsleStatus(nr, status, kommentar)
      await Promise.all([ladeAuftraege(), ladeKennzahlen()])
      return true
    } catch (e: unknown) {
      fehlerUebernehmen(e)
      return false
    }
  }

  async function ladeKennzahlen(): Promise<void> {
    try {
      kennzahlen.value = await api.ladeKennzahlen()
    } catch (e: unknown) {
      fehlerUebernehmen(e)
    }
  }

  async function ladeStammdaten(): Promise<void> {
    try {
      const [metaAntwort, laborAntwort] = await Promise.all([api.ladeMeta(), api.ladeLabore()])
      meta.value = metaAntwort
      labore.value = laborAntwort.results
    } catch (e: unknown) {
      fehlerUebernehmen(e)
    }
  }

  function setzeFilter(teil: Partial<AuftragFilter>): Promise<void> {
    Object.assign(filter, teil)
    if (teil.status) filter.status = [...teil.status]
    return ladeAuftraege()
  }

  function setzeSuche(wert: string): void {
    filter.suche = wert
    clearTimeout(sucheTimer)
    sucheTimer = setTimeout(ladeAuftraege, 300)
  }

  function zuruecksetzen(): Promise<void> {
    Object.assign(filter, { ...LEERER_FILTER, status: [] })
    return ladeAuftraege()
  }

  function uebergaengeFuer(status: Status): Wahl[] {
    const ziele = meta.value?.uebergaenge?.[status] ?? []
    const anzeigen = new Map((meta.value?.status ?? []).map((s) => [s.wert, s.anzeige]))
    return ziele.map((wert) => ({ wert, anzeige: anzeigen.get(wert) ?? wert }))
  }

  return {
    auftraege, gesamt, ausgewaehlt, kennzahlen, meta, labore, filter,
    laden, fehler, feldFehler, hatAuftraege, istLeer,
    ladeAuftraege, ladeDetail, wechsleStatus, ladeKennzahlen, ladeStammdaten,
    setzeFilter, setzeSuche, zuruecksetzen, uebergaengeFuer,
  }
})
```

## Sitzungs-Store

`stores/session.ts`

```ts
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as api from '@/api/auth'
import { ApiFehler, registriereSitzungsende, tokenSpeicher } from '@/api/client'
import type { AnmeldeDaten, Benutzer } from '@/types/auth'

export const useSitzungStore = defineStore('sitzung', () => {
  const benutzer = ref<Benutzer | null>(null)
  const laden = ref(false)
  const fehler = ref('')
  const feldFehler = ref<Record<string, string>>({})

  const angemeldet = computed(() => benutzer.value !== null)

  function zuruecksetzen(): void {
    benutzer.value = null
    fehler.value = ''
    feldFehler.value = {}
    tokenSpeicher.loesche()
  }

  registriereSitzungsende(zuruecksetzen)

  function uebernehmen(e: unknown): void {
    fehler.value = e instanceof ApiFehler ? e.message : 'Unbekannter Fehler.'
    feldFehler.value = e instanceof ApiFehler ? e.felder : {}
  }

  async function anmelden(daten: AnmeldeDaten): Promise<boolean> {
    laden.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      const sitzung = await api.anmelden(daten)
      tokenSpeicher.schreibe(sitzung.token)
      benutzer.value = sitzung.benutzer
      return true
    } catch (e: unknown) {
      uebernehmen(e)
      return false
    } finally {
      laden.value = false
    }
  }

  async function registrieren(daten: AnmeldeDaten): Promise<boolean> {
    laden.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      const sitzung = await api.registrieren(daten)
      tokenSpeicher.schreibe(sitzung.token)
      benutzer.value = sitzung.benutzer
      return true
    } catch (e: unknown) {
      uebernehmen(e)
      return false
    } finally {
      laden.value = false
    }
  }

  async function abmelden(): Promise<void> {
    try {
      await api.abmelden()
    } catch {
      // Abmelden im Frontend darf nicht am Server scheitern
    } finally {
      zuruecksetzen()
    }
  }

  async function ladeSitzung(): Promise<void> {
    if (!tokenSpeicher.lies()) return
    try {
      const antwort = await api.ladeIch()
      benutzer.value = antwort.benutzer
    } catch {
      zuruecksetzen()
    }
  }

  return {
    benutzer, laden, fehler, feldFehler, angemeldet,
    anmelden, registrieren, abmelden, ladeSitzung, zuruecksetzen,
  }
})
```

## AnmeldeAnsicht.vue

```vue
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useSitzungStore } from '@/stores/sitzung'
import { DEMO_ZUGANG } from '@/config'

const sitzung = useSitzungStore()
const { laden, fehler, feldFehler } = storeToRefs(sitzung)

const modus = ref<'anmelden' | 'registrieren'>('anmelden')
const formular = reactive({ benutzername: '', passwort: '' })

async function absenden(): Promise<void> {
  if (laden.value) return
  if (modus.value === 'anmelden') await sitzung.anmelden({ ...formular })
  else await sitzung.registrieren({ ...formular })
}

async function demoZugang(): Promise<void> {
  formular.benutzername = DEMO_ZUGANG.benutzername
  formular.passwort = DEMO_ZUGANG.passwort
  await absenden()
}
</script>

<template>
  <main class="anmeldung">
    <h1>Labor-Queue</h1>
    <p class="hinweis">Demo-Anwendung: Aufträge eines Dentallabors in der Fertigungsqueue.</p>

    <div class="rollen" role="tablist" aria-label="Anmelden oder registrieren">
      <button
        type="button"
        role="tab"
        :aria-selected="modus === 'anmelden'"
        @click="modus = 'anmelden'"
      >
        Anmelden
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="modus === 'registrieren'"
        @click="modus = 'registrieren'"
      >
        Registrieren
      </button>
    </div>

    <p v-if="fehler" class="fehler" role="alert">{{ fehler }}</p>

    <form novalidate @submit.prevent="absenden">
      <label>
        Benutzername
        <input
          v-model="formular.benutzername"
          type="text"
          autocomplete="username"
          :aria-invalid="!!feldFehler.benutzername"
        />
        <span v-if="feldFehler.benutzername" class="feld-fehler">{{ feldFehler.benutzername }}</span>
      </label>

      <label>
        Passwort
        <input
          v-model="formular.passwort"
          type="password"
          :autocomplete="modus === 'anmelden' ? 'current-password' : 'new-password'"
          :aria-invalid="!!feldFehler.passwort"
        />
        <span v-if="feldFehler.passwort" class="feld-fehler">{{ feldFehler.passwort }}</span>
      </label>

      <button type="submit" :disabled="laden">
        {{ modus === 'anmelden' ? 'Anmelden' : 'Konto anlegen' }}
      </button>
    </form>

    <button type="button" class="demo" :disabled="laden" @click="demoZugang">
      Demo-Zugang verwenden
    </button>
  </main>
</template>
```

Der Demo-Button setzt die Felder sichtbar und meldet im selben Schritt an – so ist in der Vorführung zu sehen, welche Daten verwendet werden.

## StatusBadge.vue

```vue
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  status: string
  anzeige: string
}>()

const text = computed(() => props.anzeige || props.status)
</script>

<template>
  <span class="badge" :data-status="status">{{ text }}</span>
</template>

<style scoped>
.badge {
  display: inline-block;
  padding: 0.15rem 0.55rem;
  border: 1px solid var(--farbe-neutral-300);
  border-radius: 999px;
  background: var(--farbe-neutral-100);
  font-size: 0.8125rem;
  white-space: nowrap;
}
.badge[data-status='in_fertigung'] { background: var(--farbe-info-100); border-color: var(--farbe-info-500); }
.badge[data-status='nacharbeit']  { background: var(--farbe-warnung-100); border-color: var(--farbe-warnung-500); }
.badge[data-status='abgeschlossen'] { background: var(--farbe-erfolg-100); border-color: var(--farbe-erfolg-500); }
.badge[data-status='storniert']   { background: var(--farbe-neutral-100); border-color: var(--farbe-neutral-400); color: var(--farbe-neutral-700); }
</style>
```

Der Text kommt aus `status_anzeige` der API – keine zweite Label-Tabelle im Frontend.

## AuftragTabelle.vue

```vue
<script setup lang="ts">
import StatusBadge from './StatusBadge.vue'
import { formatDatum } from '@/utils/datum'
import type { Auftrag } from '@/types/auftraege'

defineProps<{
  auftraege: Auftrag[]
  ausgewaehlt?: string | null
  laden?: boolean
}>()

defineEmits<{
  auswaehlen: [auftragsnummer: string]
  sortieren: []
}>()
</script>

<template>
  <div class="tabelle-rahmen">
    <table>
      <caption class="sr-only">Fertigungsqueue: Aufträge mit Labor, Indikation und Status</caption>
      <thead>
        <tr>
          <th scope="col">Auftrag</th>
          <th scope="col">Labor</th>
          <th scope="col">Indikation</th>
          <th scope="col">Verfahren</th>
          <th scope="col">
            <button type="button" class="sortierung" @click="$emit('sortieren')">Wunschtermin</button>
          </th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="laden">
          <td colspan="6">Aufträge werden geladen …</td>
        </tr>
        <tr v-else-if="auftraege.length === 0">
          <td colspan="6">Keine Aufträge für diese Filter.</td>
        </tr>
        <template v-else>
          <tr
            v-for="auftrag in auftraege"
            :key="auftrag.auftragsnummer"
            :class="{ ausgewaehlt: auftrag.auftragsnummer === ausgewaehlt }"
          >
            <td>
              <button type="button" class="nr" @click="$emit('auswaehlen', auftrag.auftragsnummer)">
                {{ auftrag.auftragsnummer }}
              </button>
              <span v-if="auftrag.prioritaet === 'express'" class="express">Express</span>
            </td>
            <td>{{ auftrag.labor.name }}</td>
            <td>{{ auftrag.indikation_anzeige }}</td>
            <td>{{ auftrag.verfahren_anzeige }}</td>
            <td>{{ formatDatum(auftrag.wunschtermin) }}</td>
            <td><StatusBadge :status="auftrag.status" :anzeige="auftrag.status_anzeige" /></td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.tabelle-rahmen { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 0.5rem 0.75rem; text-align: left; border-bottom: 1px solid var(--farbe-neutral-200); }
tr.ausgewaehlt { background: var(--farbe-info-50); }
.nr { background: none; border: 0; padding: 0; color: var(--farbe-primaer-700); text-decoration: underline; cursor: pointer; }
.express { margin-left: 0.4rem; font-size: 0.6875rem; text-transform: uppercase; color: var(--farbe-warnung-700); }
.sortierung { background: none; border: 0; font: inherit; cursor: pointer; text-decoration: underline; }
</style>
```

`v-if` und `v-for` nie auf demselben Element mischen (ESLint `vue/no-use-v-if-with-v-for`) – die Zeilen in ein `<template v-else>` legen.

## AuftragDetail.vue

```vue
<script setup lang="ts">
import { ref } from 'vue'
import StatusBadge from './StatusBadge.vue'
import StatusVerlauf from './StatusVerlauf.vue'
import { formatDatum, formatZeitpunkt } from '@/utils/datum'
import type { Auftrag, Wahl } from '@/types/auftraege'

defineProps<{
  auftrag: Auftrag
  uebergaenge?: Wahl[]
  laden?: boolean
  fehler?: string
}>()

const emit = defineEmits<{
  'status-wechseln': [payload: { status: string; kommentar: string }]
  schliessen: []
}>()

const kommentar = ref('')
const hinweis = ref('')

function wechseln(ziel: Wahl): void {
  hinweis.value = ''
  if (ziel.wert === 'storniert' && !kommentar.value.trim()) {
    hinweis.value = 'Bitte einen Grund für die Stornierung angeben.'
    return
  }
  emit('status-wechseln', { status: ziel.wert, kommentar: kommentar.value.trim() })
  kommentar.value = ''
}
</script>

<template>
  <aside class="detail" aria-labelledby="detail-titel">
    <header>
      <h2 id="detail-titel">{{ auftrag.auftragsnummer }}</h2>
      <button type="button" class="schliessen" aria-label="Detail schließen" @click="emit('schliessen')">×</button>
    </header>

    <p v-if="fehler" class="fehler" role="alert">{{ fehler }}</p>
    <p v-if="hinweis" class="fehler" role="alert">{{ hinweis }}</p>

    <dl>
      <dt>Labor</dt><dd>{{ auftrag.labor.name }}</dd>
      <dt>Indikation</dt><dd>{{ auftrag.indikation_anzeige }}</dd>
      <dt>Material</dt><dd>{{ auftrag.material_anzeige }}</dd>
      <dt>Verfahren</dt><dd>{{ auftrag.verfahren_anzeige }}</dd>
      <dt>Zahnhilfe</dt><dd>{{ auftrag.zahnhilfe || '–' }}</dd>
      <dt>Wunschtermin</dt><dd>{{ formatDatum(auftrag.wunschtermin) }}</dd>
      <dt>Angelegt</dt><dd>{{ formatZeitpunkt(auftrag.erstellt_am) }}</dd>
      <dt>Status</dt><dd><StatusBadge :status="auftrag.status" :anzeige="auftrag.status_anzeige" /></dd>
    </dl>

    <label class="kommentar">
      Kommentar zum Wechsel (bei Stornierung Pflicht)
      <input v-model="kommentar" type="text" maxlength="200" />
    </label>

    <div class="aktionen">
      <button
        v-for="ziel in uebergaenge"
        :key="ziel.wert"
        type="button"
        :disabled="laden"
        @click="wechseln(ziel)"
      >
        → {{ ziel.anzeige }}
      </button>
    </div>

    <StatusVerlauf :ereignisse="auftrag.ereignisse" />
  </aside>
</template>

<style scoped>
.detail { display: grid; gap: 1rem; padding: 1rem; background: var(--farbe-flaeche); border-left: 1px solid var(--farbe-neutral-200); }
header { display: flex; justify-content: space-between; align-items: center; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.35rem 1rem; margin: 0; }
dt { color: var(--farbe-neutral-600); }
dd { margin: 0; }
.aktionen { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.kommentar { display: grid; gap: 0.25rem; font-size: 0.875rem; }
.fehler { color: var(--farbe-fehler-700); }
</style>
```

Die möglichen Ziele kommen aus `meta.uebergaenge`, nicht aus einer Frontend-Tabelle.

## AuftragFormular.vue (Feldfehler)

```vue
<script setup lang="ts">
import { reactive } from 'vue'
import type { Meta, NeuerAuftrag } from '@/types/auftraege'
import type { Labor } from '@/types/labor'

const props = defineProps<{
  meta: Meta
  labore: Labor[]
  feldFehler?: Record<string, string>
  laden?: boolean
}>()

const emit = defineEmits<{
  anlegen: [daten: NeuerAuftrag]
  abbrechen: []
}>()

const formular = reactive<NeuerAuftrag>({
  labor: 0,
  indikation: 'krone',
  material: 'zirkon_ml',
  verfahren: 'fraesen',
  stl_mundsituation: '',
  stl_konstruktion: '',
  zahnhilfe: '',
  prioritaet: 'normal',
  wunschtermin: '',
  kommentar: '',
})

function absenden(): void {
  if (props.laden) return
  emit('anlegen', { ...formular })
}
</script>

<template>
  <form class="formular" novalidate @submit.prevent="absenden">
    <label>
      Labor
      <select v-model.number="formular.labor" :aria-invalid="!!feldFehler?.labor">
        <option :value="0" disabled>Bitte wählen</option>
        <option v-for="labor in labore" :key="labor.id" :value="labor.id">{{ labor.name }}</option>
      </select>
      <span v-if="feldFehler?.labor" class="feld-fehler">{{ feldFehler.labor }}</span>
    </label>

    <label>
      Indikation
      <select v-model="formular.indikation">
        <option v-for="eintrag in meta.indikationen" :key="eintrag.wert" :value="eintrag.wert">
          {{ eintrag.anzeige }}
        </option>
      </select>
    </label>

    <label>
      Material
      <select v-model="formular.material">
        <option v-for="eintrag in meta.materialien" :key="eintrag.wert" :value="eintrag.wert">
          {{ eintrag.anzeige }}
        </option>
      </select>
    </label>

    <label>
      Verfahren
      <select v-model="formular.verfahren">
        <option v-for="eintrag in meta.verfahren" :key="eintrag.wert" :value="eintrag.wert">
          {{ eintrag.anzeige }}
        </option>
      </select>
      <span v-if="feldFehler.verfahren" class="feld-fehler">{{ feldFehler.verfahren }}</span>
    </label>

    <label>
      STL Mundsituation
      <input v-model="formular.stl_mundsituation" type="text" :aria-invalid="!!feldFehler?.stl_mundsituation" />
      <span v-if="feldFehler?.stl_mundsituation" class="feld-fehler">{{ feldFehler.stl_mundsituation }}</span>
    </label>

    <label>
      STL Konstruktion
      <input v-model="formular.stl_konstruktion" type="text" :aria-invalid="!!feldFehler?.stl_konstruktion" />
      <span v-if="feldFehler?.stl_konstruktion" class="feld-fehler">{{ feldFehler.stl_konstruktion }}</span>
    </label>

    <p v-if="feldFehler?.wunschtermin" class="feld-fehler">{{ feldFehler.wunschtermin }}</p>

    <div class="aktionen">
      <button type="submit" :disabled="laden">Auftrag anlegen</button>
      <button type="button" class="sekundaer" @click="emit('abbrechen')">Abbrechen</button>
    </div>
  </form>
</template>
```

Hinweis: `labor` ist im Typ `number`; `v-model.number` liefert bereits eine Zahl, eine Konvertierung beim Absenden ist nicht nötig. Der Test deckt ab, dass `0` (nichts gewählt) nicht gesendet wird.

## CSS-Tokens

`styles/tokens.css`

```css
:root {
  --farbe-primaer-700: #0b4f6c;
  --farbe-flaeche: #ffffff;
  --farbe-hintergrund: #f6f7f9;
  --farbe-neutral-100: #f0f1f3;
  --farbe-neutral-200: #dcdee2;
  --farbe-neutral-300: #c3c7ce;
  --farbe-neutral-400: #9aa0a9;
  --farbe-neutral-600: #5a616b;
  --farbe-neutral-700: #3d444d;
  --farbe-info-50: #eef6fb;
  --farbe-info-100: #d9ebf7;
  --farbe-info-500: #2b7cb0;
  --farbe-warnung-100: #fdf1d8;
  --farbe-warnung-500: #b57b00;
  --farbe-warnung-700: #7a5200;
  --farbe-erfolg-100: #e3f3e6;
  --farbe-erfolg-500: #2f7d43;
  --farbe-fehler-700: #9b1c1c;

  --abstand-1: 0.25rem;
  --abstand-2: 0.5rem;
  --abstand-3: 0.75rem;
  --abstand-4: 1rem;
  --abstand-6: 1.5rem;
  --radius: 6px;
  --schrift: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --schrift-mono: ui-monospace, "SFMono-Regular", Menlo, monospace;
}
```

`styles/basis.css` enthält `box-sizing: border-box`, Grundtypografie, `.sr-only` und:

```css
:focus-visible { outline: 3px solid var(--farbe-info-500); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }
```

## Tests

`stores/orders.spec.ts`

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuftraegeStore } from '@/stores/auftraege'
import { ApiFehler } from '@/api/client'
import * as api from '@/api/auftraege'
import type { Auftrag, Paginiert } from '@/types/auftraege'

vi.mock('@/api/auftraege')

function macheAuftrag(teil: Partial<Auftrag> = {}): Auftrag {
  return {
    auftragsnummer: 'AU-2026-0001',
    labor: { id: 1, name: 'Zahntechnik Bergmann', kundennummer: 'L-1001' },
    indikation: 'krone',
    indikation_anzeige: 'Krone',
    material: 'zirkon_ml',
    material_anzeige: 'Zirkon ML',
    verfahren: 'fraesen',
    verfahren_anzeige: 'Fräsen',
    stl_mundsituation: '',
    stl_konstruktion: 'konstruktion.stl',
    zahnhilfe: '',
    angulation_grad: null,
    prioritaet: 'normal',
    wunschtermin: '2026-12-19',
    status: 'eingegangen',
    status_anzeige: 'Eingegangen',
    kommentar: '',
    erstellt_am: '2026-12-10T09:15:00+01:00',
    geaendert_am: '2026-12-10T09:15:00+01:00',
    ...teil,
  }
}

function macheSeite(results: Auftrag[]): Paginiert<Auftrag> {
  return { count: results.length, next: null, previous: null, results }
}

describe('Auftraege-Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('füllt Liste und Gesamtzahl beim Laden', async () => {
    vi.mocked(api.ladeAuftraege).mockResolvedValue(
      macheSeite([macheAuftrag(), macheAuftrag({ auftragsnummer: 'AU-2026-0002' })]),
    )
    const store = useAuftraegeStore()

    await store.ladeAuftraege()

    expect(store.auftraege).toHaveLength(2)
    expect(store.gesamt).toBe(2)
    expect(store.fehler).toBe('')
    expect(store.laden).toBe(false)
  })

  it('meldet einen nicht erreichbaren Server und leert die Liste', async () => {
    vi.mocked(api.ladeAuftraege).mockRejectedValue(new ApiFehler(0, 'Der Server ist nicht erreichbar.'))
    const store = useAuftraegeStore()

    await store.ladeAuftraege()

    expect(store.fehler).toContain('nicht erreichbar')
    expect(store.auftraege).toEqual([])
  })

  it('baut die Filter als Query-Parameter', async () => {
    vi.mocked(api.ladeAuftraege).mockResolvedValue(macheSeite([]))
    const store = useAuftraegeStore()

    await store.setzeFilter({ status: ['geprueft'], verfahren: 'hybrid', ordering: '-wunschtermin' })

    expect(api.ladeAuftraege).toHaveBeenCalledWith(
      expect.objectContaining({ status: ['geprueft'], verfahren: 'hybrid', ordering: '-wunschtermin' }),
    )
  })
})
```

`stores/session.spec.ts`

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSitzungStore } from '@/stores/sitzung'
import { ApiFehler, tokenSpeicher } from '@/api/client'
import * as api from '@/api/auth'

vi.mock('@/api/auth')

describe('Sitzungs-Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    localStorage.clear()
  })

  it('merkt sich Token und Nutzer beim Anmelden', async () => {
    vi.mocked(api.anmelden).mockResolvedValue({
      token: 'abc123',
      benutzer: { id: 1, benutzername: 'demo' },
    })
    const store = useSitzungStore()

    const ok = await store.anmelden({ benutzername: 'demo', passwort: 'demo1234' })

    expect(ok).toBe(true)
    expect(store.angemeldet).toBe(true)
    expect(tokenSpeicher.lies()).toBe('abc123')
  })

  it('zeigt bei falschen Daten eine deutsche Meldung', async () => {
    vi.mocked(api.anmelden).mockRejectedValue(
      new ApiFehler(401, 'Benutzername oder Passwort ist falsch.'),
    )
    const store = useSitzungStore()

    await store.anmelden({ benutzername: 'demo', passwort: 'falsch' })

    expect(store.fehler).toContain('falsch')
    expect(store.angemeldet).toBe(false)
  })

  it('räumt beim Abmelden Token und Nutzer auf', async () => {
    vi.mocked(api.abmelden).mockResolvedValue(undefined)
    tokenSpeicher.schreibe('abc123')
    const store = useSitzungStore()

    await store.abmelden()

    expect(store.angemeldet).toBe(false)
    expect(tokenSpeicher.lies()).toBeNull()
  })
})
```

`components/AnmeldeAnsicht.spec.ts`

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AnmeldeAnsicht from '@/components/AnmeldeAnsicht.vue'
import { useSitzungStore } from '@/stores/sitzung'

describe('AnmeldeAnsicht', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('trägt mit dem Demo-Button beide Felder und meldet genau einmal an', async () => {
    const store = useSitzungStore()
    const anmelden = vi.spyOn(store, 'anmelden').mockResolvedValue(true)
    const wrapper = mount(AnmeldeAnsicht)

    await wrapper.get('button.demo').trigger('click')

    const felder = wrapper.findAll('input')
    expect((felder[0]!.element as HTMLInputElement).value).toBe('demo')
    expect((felder[1]!.element as HTMLInputElement).value).toBe('demo1234')
    expect(anmelden).toHaveBeenCalledTimes(1)
  })
})
```

`components/AuftragTabelle.spec.ts`

```ts
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AuftragTabelle from '@/components/AuftragTabelle.vue'
import type { Auftrag } from '@/types/auftraege'

const auftrag: Auftrag = {
  auftragsnummer: 'AU-2026-0001',
  labor: { id: 1, name: 'Zahntechnik Bergmann', kundennummer: 'L-1001' },
  indikation: 'teleskop',
  indikation_anzeige: 'Teleskop (Kombitechnik)',
  material: 'cocr_hybrid',
  material_anzeige: 'CoCr Hybrid',
  verfahren: 'hybrid',
  verfahren_anzeige: 'Hybrid (SLM + Nachfräsen)',
  stl_mundsituation: 'scan.stl',
  stl_konstruktion: 'konstruktion.stl',
  zahnhilfe: '36',
  angulation_grad: null,
  prioritaet: 'normal',
  wunschtermin: '2026-12-19',
  status: 'in_fertigung',
  status_anzeige: 'In Fertigung',
  kommentar: '',
  erstellt_am: '2026-12-10T09:15:00+01:00',
  geaendert_am: '2026-12-12T08:02:00+01:00',
}

describe('AuftragTabelle', () => {
  it('zeigt Zeile und sendet die Auftragsnummer bei Klick', async () => {
    const wrapper = mount(AuftragTabelle, { props: { auftraege: [auftrag] } })

    expect(wrapper.text()).toContain('AU-2026-0001')
    await wrapper.get('button.nr').trigger('click')

    expect(wrapper.emitted('auswaehlen')?.[0]).toEqual(['AU-2026-0001'])
  })

  it('zeigt einen leeren Zustand statt einer leeren Fläche', () => {
    const wrapper = mount(AuftragTabelle, { props: { auftraege: [] } })
    expect(wrapper.text()).toContain('Keine Aufträge')
  })
})
```

`api/orders.spec.ts`

```ts
import { describe, expect, it } from 'vitest'
import { zuQuery } from '@/api/auftraege'
import type { AuftragFilter } from '@/types/auftraege'

const leer: AuftragFilter = { status: [], verfahren: '', labor: '', suche: '', ordering: '' }

describe('zuQuery', () => {
  it('verbindet Statuswerte mit Komma und lässt leere Felder weg', () => {
    expect(zuQuery({ ...leer, status: ['geprueft', 'in_fertigung'], ordering: 'wunschtermin' }))
      .toBe('?status=geprueft%2Cin_fertigung&ordering=wunschtermin')
  })

  it('liefert einen leeren String ohne Filter', () => {
    expect(zuQuery(leer)).toBe('')
  })
})
```

`utils/date.ts` und Test:

```ts
const datumsFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
const zeitFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' })

export function formatDatum(iso: string | null | undefined): string {
  if (!iso) return '–'
  const datum = new Date(`${iso}T00:00:00`)
  return Number.isNaN(datum.getTime()) ? '–' : datumsFormat.format(datum)
}

export function formatZeitpunkt(iso: string | null | undefined): string {
  if (!iso) return '–'
  const datum = new Date(iso)
  return Number.isNaN(datum.getTime()) ? '–' : zeitFormat.format(datum)
}
```
