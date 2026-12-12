# Komponenten- und Datenmuster

Vorlagen zum Kopieren und Anpassen. Alle Pfade relativ zu `frontend/src/`.

## API-Client {#api-client}

`api/client.js`

```js
const BASIS = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api'

export class ApiFehler extends Error {
  constructor(status, message, felder = {}) {
    super(message)
    this.name = 'ApiFehler'
    this.status = status
    this.felder = felder
  }
}

async function anfrage(pfad, { methode = 'GET', daten, signal } = {}) {
  let antwort
  try {
    antwort = await fetch(`${BASIS}${pfad}`, {
      method: methode,
      headers: daten ? { 'Content-Type': 'application/json' } : undefined,
      body: daten ? JSON.stringify(daten) : undefined,
      signal,
    })
  } catch {
    throw new ApiFehler(0, 'Der Server ist nicht erreichbar. Läuft das Backend?')
  }

  if (antwort.status === 204) return null

  const koerper = await antwort.json().catch(() => ({}))
  if (!antwort.ok) {
    const felder = {}
    for (const [feld, meldungen] of Object.entries(koerper)) {
      if (Array.isArray(meldungen)) felder[feld] = meldungen.join(' ')
    }
    throw new ApiFehler(
      antwort.status,
      koerper.detail ?? koerper.non_field_errors?.join(' ') ?? 'Die Anfrage ist fehlgeschlagen.',
      felder,
    )
  }
  return koerper
}

export { anfrage }
```

`api/auftraege.js`

```js
import { anfrage } from './client'

const FILTER_FELDER = ['verfahren', 'material', 'indikation', 'prioritaet', 'labor', 'suche', 'ordering']

export function zuQuery(filter) {
  const p = new URLSearchParams()
  if (filter.status?.length) p.set('status', filter.status.join(','))
  for (const feld of FILTER_FELDER) {
    if (filter[feld]) p.set(feld, filter[feld])
  }
  const query = p.toString()
  return query ? `?${query}` : ''
}

export const ladeAuftraege = (filter) => anfrage(`/auftraege/${zuQuery(filter)}`)
export const ladeAuftrag = (nr) => anfrage(`/auftraege/${nr}/`)
export const legeAuftragAn = (daten) => anfrage('/auftraege/', { methode: 'POST', daten })
export const wechsleStatus = (nr, status, kommentar) =>
  anfrage(`/auftraege/${nr}/status/`, { methode: 'POST', daten: { status, kommentar } })
export const ladeMeta = () => anfrage('/meta/')
export const ladeKennzahlen = () => anfrage('/kennzahlen/')
export const ladeLabore = () => anfrage('/labore/?aktiv=true')
```

## Store

`stores/auftraege.js`

```js
import { computed, reactive, ref } from 'vue'
import { defineStore } from 'pinia'
import { ApiFehler } from '@/api/client'
import * as api from '@/api/auftraege'

const LEERER_FILTER = { status: [], verfahren: '', labor: '', suche: '', ordering: 'wunschtermin' }

export const useAuftraegeStore = defineStore('auftraege', () => {
  const auftraege = ref([])
  const gesamt = ref(0)
  const ausgewaehlt = ref(null)
  const kennzahlen = ref(null)
  const meta = ref(null)
  const labore = ref([])
  const filter = reactive({ ...LEERER_FILTER, status: [] })
  const laden = ref(false)
  const fehler = ref('')
  const feldFehler = ref({})

  const hatAuftraege = computed(() => auftraege.value.length > 0)
  const istLeer = computed(() => !laden.value && auftraege.value.length === 0)

  let sucheTimer = null

  function fehlerUebernehmen(e) {
    fehler.value = e instanceof ApiFehler ? e.message : 'Unbekannter Fehler.'
    feldFehler.value = e instanceof ApiFehler ? e.felder : {}
  }

  async function ladeAuftraege() {
    laden.value = true
    fehler.value = ''
    try {
      const antwort = await api.ladeAuftraege(filter)
      auftraege.value = antwort.results
      gesamt.value = antwort.count
    } catch (e) {
      auftraege.value = []
      gesamt.value = 0
      fehlerUebernehmen(e)
    } finally {
      laden.value = false
    }
  }

  async function ladeDetail(nr) {
    fehler.value = ''
    feldFehler.value = {}
    try {
      ausgewaehlt.value = await api.ladeAuftrag(nr)
    } catch (e) {
      fehlerUebernehmen(e)
    }
  }

  async function wechsleStatus(nr, status, kommentar) {
    feldFehler.value = {}
    try {
      ausgewaehlt.value = await api.wechsleStatus(nr, status, kommentar)
      await Promise.all([ladeAuftraege(), ladeKennzahlen()])
      return true
    } catch (e) {
      fehlerUebernehmen(e)
      return false
    }
  }

  async function ladeKennzahlen() {
    try {
      kennzahlen.value = await api.ladeKennzahlen()
    } catch (e) {
      fehlerUebernehmen(e)
    }
  }

  async function ladeStammdaten() {
    try {
      const [metaAntwort, laborAntwort] = await Promise.all([api.ladeMeta(), api.ladeLabore()])
      meta.value = metaAntwort
      labore.value = laborAntwort.results
    } catch (e) {
      fehlerUebernehmen(e)
    }
  }

  function setzeFilter(teil) {
    Object.assign(filter, teil)
    if (Array.isArray(teil.status)) filter.status = [...teil.status]
    return ladeAuftraege()
  }

  function setzeSuche(wert) {
    filter.suche = wert
    clearTimeout(sucheTimer)
    sucheTimer = setTimeout(ladeAuftraege, 300)
  }

  function zuruecksetzen() {
    Object.assign(filter, { ...LEERER_FILTER, status: [] })
    return ladeAuftraege()
  }

  function uebergaengeFuer(status) {
    const ziele = meta.value?.uebergaenge?.[status] ?? []
    const anzeigen = Object.fromEntries((meta.value?.status ?? []).map((s) => [s.wert, s.anzeige]))
    return ziele.map((wert) => ({ wert, anzeige: anzeigen[wert] ?? wert }))
  }

  return {
    auftraege, gesamt, ausgewaehlt, kennzahlen, meta, labore, filter,
    laden, fehler, feldFehler, hatAuftraege, istLeer,
    ladeAuftraege, ladeDetail, wechsleStatus, ladeKennzahlen, ladeStammdaten,
    setzeFilter, setzeSuche, zuruecksetzen, uebergaengeFuer,
  }
})
```

## StatusBadge.vue

```vue
<script setup>
import { computed } from 'vue'

const props = defineProps({
  status: { type: String, required: true },
  anzeige: { type: String, required: true },
})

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
<script setup>
import StatusBadge from './StatusBadge.vue'
import { formatDatum } from '@/utils/datum'

defineProps({
  auftraege: { type: Array, required: true },
  ausgewaehlt: { type: String, default: null },
  laden: { type: Boolean, default: false },
})

defineEmits(['auswaehlen', 'sortieren'])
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
<script setup>
import { ref } from 'vue'
import StatusBadge from './StatusBadge.vue'
import StatusVerlauf from './StatusVerlauf.vue'
import { formatDatum, formatZeitpunkt } from '@/utils/datum'

defineProps({
  auftrag: { type: Object, required: true },
  uebergaenge: { type: Array, default: () => [] },
  laden: { type: Boolean, default: false },
  fehler: { type: String, default: '' },
})

const emit = defineEmits(['status-wechseln', 'schliessen'])

const kommentar = ref('')
const hinweis = ref('')

function wechseln(ziel) {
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
<script setup>
import { reactive } from 'vue'

const props = defineProps({
  meta: { type: Object, required: true },
  labore: { type: Array, required: true },
  feldFehler: { type: Object, default: () => ({}) },
  laden: { type: Boolean, default: false },
})

const emit = defineEmits(['anlegen', 'abbrechen'])

const formular = reactive({
  labor: '', indikation: 'krone', material: 'zirkon_ml', verfahren: 'fraesen',
  stl_mundsituation: '', stl_konstruktion: '', zahnhilfe: '',
  prioritaet: 'normal', wunschtermin: '', kommentar: '',
})

function absenden() {
  if (props.laden) return
  emit('anlegen', { ...formular, labor: Number(formular.labor) })
}
</script>

<template>
  <form class="formular" novalidate @submit.prevent="absenden">
    <label>
      Labor
      <select v-model="formular.labor" :aria-invalid="!!feldFehler.labor">
        <option value="" disabled>Bitte wählen</option>
        <option v-for="labor in labore" :key="labor.id" :value="labor.id">{{ labor.name }}</option>
      </select>
      <span v-if="feldFehler.labor" class="feld-fehler">{{ feldFehler.labor }}</span>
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
      <input v-model="formular.stl_mundsituation" type="text" :aria-invalid="!!feldFehler.stl_mundsituation" />
      <span v-if="feldFehler.stl_mundsituation" class="feld-fehler">{{ feldFehler.stl_mundsituation }}</span>
    </label>

    <label>
      STL Konstruktion
      <input v-model="formular.stl_konstruktion" type="text" :aria-invalid="!!feldFehler.stl_konstruktion" />
      <span v-if="feldFehler.stl_konstruktion" class="feld-fehler">{{ feldFehler.stl_konstruktion }}</span>
    </label>

    <p v-if="feldFehler.wunschtermin" class="feld-fehler">{{ feldFehler.wunschtermin }}</p>

    <div class="aktionen">
      <button type="submit" :disabled="laden">Auftrag anlegen</button>
      <button type="button" class="sekundaer" @click="emit('abbrechen')">Abbrechen</button>
    </div>
  </form>
</template>
```

Hinweis: `labor` wird in der API als Zahl erwartet – das Formular konvertiert beim Absenden. Der Test deckt diese Konvertierung ab.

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

`stores/auftraege.spec.js`

```js
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuftraegeStore } from '@/stores/auftraege'
import { ApiFehler } from '@/api/client'
import * as api from '@/api/auftraege'

vi.mock('@/api/auftraege')

describe('Auftraege-Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('füllt Liste und Gesamtzahl beim Laden', async () => {
    api.ladeAuftraege.mockResolvedValue({
      count: 2,
      results: [{ auftragsnummer: 'AU-2026-0001' }, { auftragsnummer: 'AU-2026-0002' }],
    })
    const store = useAuftraegeStore()

    await store.ladeAuftraege()

    expect(store.auftraege).toHaveLength(2)
    expect(store.gesamt).toBe(2)
    expect(store.fehler).toBe('')
    expect(store.laden).toBe(false)
  })

  it('meldet einen nicht erreichbaren Server und leert die Liste', async () => {
    api.ladeAuftraege.mockRejectedValue(new ApiFehler(0, 'Der Server ist nicht erreichbar.'))
    const store = useAuftraegeStore()

    await store.ladeAuftraege()

    expect(store.fehler).toContain('nicht erreichbar')
    expect(store.auftraege).toEqual([])
  })

  it('baut die Filter als Query-Parameter', async () => {
    api.ladeAuftraege.mockResolvedValue({ count: 0, results: [] })
    const store = useAuftraegeStore()

    await store.setzeFilter({ status: ['geprueft'], verfahren: 'hybrid', ordering: '-wunschtermin' })

    expect(api.ladeAuftraege).toHaveBeenCalledWith(
      expect.objectContaining({ status: ['geprueft'], verfahren: 'hybrid', ordering: '-wunschtermin' }),
    )
  })
})
```

`components/AuftragTabelle.spec.js`

```js
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AuftragTabelle from '@/components/AuftragTabelle.vue'

const auftrag = {
  auftragsnummer: 'AU-2026-0001',
  labor: { name: 'Zahntechnik Bergmann' },
  indikation_anzeige: 'Teleskop (Kombitechnik)',
  verfahren_anzeige: 'Hybrid (SLM + Nachfräsen)',
  wunschtermin: '2026-12-19',
  status: 'in_fertigung',
  status_anzeige: 'In Fertigung',
  prioritaet: 'normal',
}

describe('AuftragTabelle', () => {
  it('zeigt Zeile und sendet die Auftragsnummer bei Klick', async () => {
    const wrapper = mount(AuftragTabelle, { props: { auftraege: [auftrag] } })

    expect(wrapper.text()).toContain('AU-2026-0001')
    await wrapper.get('button.nr').trigger('click')

    expect(wrapper.emitted('auswaehlen')[0]).toEqual(['AU-2026-0001'])
  })

  it('zeigt einen leeren Zustand statt einer leeren Fläche', () => {
    const wrapper = mount(AuftragTabelle, { props: { auftraege: [] } })
    expect(wrapper.text()).toContain('Keine Aufträge')
  })
})
```

`api/auftraege.spec.js`

```js
import { describe, expect, it } from 'vitest'
import { zuQuery } from '@/api/auftraege'

describe('zuQuery', () => {
  it('verbindet Statuswerte mit Komma und lässt leere Felder weg', () => {
    expect(zuQuery({ status: ['geprueft', 'in_fertigung'], verfahren: '', suche: '', ordering: 'wunschtermin' }))
      .toBe('?status=geprueft%2Cin_fertigung&ordering=wunschtermin')
  })

  it('liefert einen leeren String ohne Filter', () => {
    expect(zuQuery({ status: [] })).toBe('')
  })
})
```

`utils/datum.js` und Test:

```js
const datumsFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
const zeitFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' })

export function formatDatum(iso) {
  if (!iso) return '–'
  const datum = new Date(`${iso}T00:00:00`)
  return Number.isNaN(datum.getTime()) ? '–' : datumsFormat.format(datum)
}

export function formatZeitpunkt(iso) {
  if (!iso) return '–'
  const datum = new Date(iso)
  return Number.isNaN(datum.getTime()) ? '–' : zeitFormat.format(datum)
}
```
