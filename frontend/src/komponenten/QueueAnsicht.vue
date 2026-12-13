<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAuftraegeStore } from '@/stores/auftraege'
import { formatiereDatum } from '@/utils/datum'
import { STATUS_REIHENFOLGE } from '@/utils/status'
import type { Auftrag, AuftragFilter, Prioritaet, Status } from '@/types/auftraege'

interface Auswahl {
  wert: string
  anzeige: string
}

type SortierFeld = 'auftragsnummer' | 'wunschtermin' | 'status' | 'prioritaet'

const PRIORITAET_REIHENFOLGE: Prioritaet[] = ['normal', 'express']

const store = useAuftraegeStore()

/** Anzeigetexte, die die API in den geladenen Zeilen mitliefert. */
const statusAnzeigen = ref<Record<string, string>>({})
const verfahrenAnzeigen = ref<Record<string, string>>({})
const prioritaetAnzeigen = ref<Record<string, string>>({})

const suchbegriff = ref(store.filter.suche ?? '')
let suchTimer: number | undefined

const laborWert = computed(() =>
  store.filter.labor === undefined ? '' : String(store.filter.labor),
)

const filterAktiv = computed(
  () =>
    (store.filter.status?.length ?? 0) > 0 ||
    (store.filter.verfahren ?? '') !== '' ||
    store.filter.prioritaet !== undefined ||
    store.filter.labor !== undefined ||
    (store.filter.suche ?? '') !== '' ||
    store.filter.ueberfaellig === true,
)

const statusOptionen = computed<Auswahl[]>(() =>
  optionenAus(statusAnzeigen.value, STATUS_REIHENFOLGE),
)

const verfahrenOptionen = computed<Auswahl[]>(() =>
  optionenAus(verfahrenAnzeigen.value, []),
)

const prioritaetOptionen = computed<Auswahl[]>(() =>
  optionenAus(prioritaetAnzeigen.value, PRIORITAET_REIHENFOLGE),
)

// Die Optionen stammen aus den Zeilen der API, damit Labels nicht doppelt
// gepflegt werden. Einmal gesehene Werte bleiben erhalten, auch wenn ein
// Filter sie gerade aus der Liste nimmt.
watch(
  () => store.auftraege,
  (zeilen) => {
    for (const auftrag of zeilen) {
      statusAnzeigen.value[auftrag.status] = auftrag.status_anzeige
      verfahrenAnzeigen.value[auftrag.verfahren] = auftrag.verfahren_anzeige
      prioritaetAnzeigen.value[auftrag.prioritaet] = auftrag.prioritaet_anzeige
    }
  },
  { immediate: true },
)

onMounted(() => {
  void store.laden()
  void store.laboreLaden()
})

onBeforeUnmount(() => {
  timerLoeschen()
  store.zuruecksetzen()
})

function optionenAus(anzeigen: Record<string, string>, reihenfolge: string[]): Auswahl[] {
  return Object.entries(anzeigen)
    .map(([wert, anzeige]) => ({ wert, anzeige }))
    .sort((links, rechts) => {
      const rangLinks = reihenfolge.indexOf(links.wert)
      const rangRechts = reihenfolge.indexOf(rechts.wert)
      const sortiertLinks = rangLinks === -1 ? reihenfolge.length : rangLinks
      const sortiertRechts = rangRechts === -1 ? reihenfolge.length : rangRechts
      return sortiertLinks === sortiertRechts
        ? links.anzeige.localeCompare(rechts.anzeige, 'de')
        : sortiertLinks - sortiertRechts
    })
}

function wertAusEreignis(ereignis: Event): string {
  return (ereignis.target as HTMLSelectElement | HTMLInputElement).value
}

/** Filteränderung: Seite auf 1 und Liste neu laden. */
function filterSetzen(teil: Partial<AuftragFilter>): void {
  void store.laden({ ...store.filter, ...teil, page: 1 })
}

function istStatusAktiv(wert: string): boolean {
  return (store.filter.status ?? []).includes(wert as Status)
}

function statusUmschalten(wert: string): void {
  const aktuell = store.filter.status ?? []
  const status = wert as Status
  const neu = aktuell.includes(status)
    ? aktuell.filter((eintrag) => eintrag !== status)
    : [...aktuell, status]
  filterSetzen({ status: neu })
}

function verfahrenGeaendert(ereignis: Event): void {
  filterSetzen({ verfahren: wertAusEreignis(ereignis) })
}

function prioritaetGeaendert(ereignis: Event): void {
  const wert = wertAusEreignis(ereignis)
  filterSetzen({ prioritaet: wert === '' ? undefined : (wert as Prioritaet) })
}

function laborGeaendert(ereignis: Event): void {
  const wert = wertAusEreignis(ereignis)
  filterSetzen({ labor: wert === '' ? undefined : Number(wert) })
}

function ueberfaelligGeaendert(ereignis: Event): void {
  filterSetzen({ ueberfaellig: (ereignis.target as HTMLInputElement).checked })
}

/** Suche mit 300 ms Verzögerung, damit nicht jeder Tastendruck lädt. */
function sucheGeaendert(ereignis: Event): void {
  const wert = wertAusEreignis(ereignis)
  suchbegriff.value = wert
  timerLoeschen()
  suchTimer = window.setTimeout(() => {
    suchTimer = undefined
    filterSetzen({ suche: wert.trim() })
  }, 300)
}

function timerLoeschen(): void {
  if (suchTimer !== undefined) {
    window.clearTimeout(suchTimer)
    suchTimer = undefined
  }
}

function filterZuruecksetzen(): void {
  timerLoeschen()
  suchbegriff.value = ''
  void store.laden({
    status: [],
    verfahren: '',
    material: '',
    indikation: '',
    prioritaet: undefined,
    labor: undefined,
    suche: '',
    ueberfaellig: false,
    ordering: 'wunschtermin',
    page: 1,
  })
}

function erneutVersuchen(): void {
  void store.laden()
}

/** Öffnet das Detail-Panel für eine Zeile. */
function oeffnen(auftrag: Auftrag): void {
  void store.detailLaden(auftrag.auftragsnummer)
}

function seiteWechseln(richtung: 1 | -1): void {
  const aktuelleSeite = store.filter.page ?? 1
  void store.laden({ ...store.filter, page: Math.max(1, aktuelleSeite + richtung) })
}

function ariaSort(feld: SortierFeld): 'ascending' | 'descending' | 'none' {
  const aktuell = store.filter.ordering ?? ''
  if (aktuell === feld) return 'ascending'
  if (aktuell === `-${feld}`) return 'descending'
  return 'none'
}

function sortierPfeil(feld: SortierFeld): string {
  const richtung = ariaSort(feld)
  if (richtung === 'ascending') return '↑'
  if (richtung === 'descending') return '↓'
  return '↕'
}

function sortiere(feld: SortierFeld): void {
  const neu = store.filter.ordering === feld ? `-${feld}` : feld
  filterSetzen({ ordering: neu })
}
</script>

<template>
  <section
    class="queue"
    aria-labelledby="queue-titel"
  >
    <div class="queue-kopf">
      <h2 id="queue-titel">
        Aufträge
      </h2>
    </div>

    <form
      class="filter"
      @submit.prevent
    >
      <fieldset
        v-if="statusOptionen.length > 0"
        class="filter-status"
      >
        <legend>Status</legend>
        <div class="chips">
          <label
            v-for="option in statusOptionen"
            :key="option.wert"
            class="chip"
            :class="{ 'chip--aktiv': istStatusAktiv(option.wert) }"
          >
            <input
              type="checkbox"
              :value="option.wert"
              :checked="istStatusAktiv(option.wert)"
              @change="statusUmschalten(option.wert)"
            >
            <span>{{ option.anzeige }}</span>
          </label>
        </div>
      </fieldset>

      <div class="filter-felder">
        <div class="feld">
          <label for="filter-verfahren">Verfahren</label>
          <select
            id="filter-verfahren"
            :value="store.filter.verfahren ?? ''"
            @change="verfahrenGeaendert"
          >
            <option value="">
              Alle Verfahren
            </option>
            <option
              v-for="option in verfahrenOptionen"
              :key="option.wert"
              :value="option.wert"
            >
              {{ option.anzeige }}
            </option>
          </select>
        </div>

        <div class="feld">
          <label for="filter-prioritaet">Priorität</label>
          <select
            id="filter-prioritaet"
            :value="store.filter.prioritaet ?? ''"
            @change="prioritaetGeaendert"
          >
            <option value="">
              Alle Prioritäten
            </option>
            <option
              v-for="option in prioritaetOptionen"
              :key="option.wert"
              :value="option.wert"
            >
              {{ option.anzeige }}
            </option>
          </select>
        </div>

        <div class="feld">
          <label for="filter-labor">Labor</label>
          <select
            id="filter-labor"
            :value="laborWert"
            @change="laborGeaendert"
          >
            <option value="">
              Alle Labore
            </option>
            <option
              v-for="labor in store.labore"
              :key="labor.id"
              :value="String(labor.id)"
            >
              {{ labor.name }} ({{ labor.kundennummer }})
            </option>
          </select>
        </div>

        <div class="feld">
          <label for="filter-suche">Suche</label>
          <input
            id="filter-suche"
            type="search"
            :value="suchbegriff"
            placeholder="Nummer, Zahnhilfe, Labor …"
            autocomplete="off"
            @input="sucheGeaendert"
          >
        </div>

        <label
          class="feld feld--check"
          for="filter-ueberfaellig"
        >
          <input
            id="filter-ueberfaellig"
            type="checkbox"
            :checked="store.filter.ueberfaellig === true"
            @change="ueberfaelligGeaendert"
          >
          <span>Nur überfällige Aufträge</span>
        </label>
      </div>

      <div
        v-if="filterAktiv"
        class="filter-fuss"
      >
        <button
          type="button"
          class="knopf knopf--still"
          @click="filterZuruecksetzen"
        >
          Filter zurücksetzen
        </button>
      </div>
    </form>

    <div
      v-if="store.fehler"
      class="fehler-banner"
      role="alert"
    >
      <p class="fehler-text">
        {{ store.fehler }}
      </p>
      <button
        type="button"
        class="knopf knopf--still"
        :disabled="store.laedt"
        @click="erneutVersuchen"
      >
        Erneut versuchen
      </button>
    </div>

    <p
      v-if="store.laedt"
      class="lade-hinweis"
      role="status"
    >
      Aufträge werden geladen …
    </p>

    <div
      v-if="store.istLeer"
      class="leer"
    >
      <p class="leer-titel">
        Keine Aufträge für diese Filter.
      </p>
      <p class="hinweis">
        Prüfen Sie Suche und Filter oder setzen Sie sie zurück.
      </p>
      <button
        type="button"
        class="knopf"
        @click="filterZuruecksetzen"
      >
        Filter zurücksetzen
      </button>
    </div>

    <template v-if="store.hatAuftraege">
      <div
        class="tabelle-rahmen"
        :aria-busy="store.laedt"
      >
        <table class="tabelle">
          <caption class="sr-only">
            Aufträge der Queue
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                :aria-sort="ariaSort('auftragsnummer')"
              >
                <button
                  type="button"
                  class="sortier-knopf"
                  @click="sortiere('auftragsnummer')"
                >
                  Auftragsnummer
                  <span aria-hidden="true">{{ sortierPfeil('auftragsnummer') }}</span>
                </button>
              </th>
              <th scope="col">
                Labor
              </th>
              <th scope="col">
                Verfahren
              </th>
              <th
                scope="col"
                :aria-sort="ariaSort('prioritaet')"
              >
                <button
                  type="button"
                  class="sortier-knopf"
                  @click="sortiere('prioritaet')"
                >
                  Priorität
                  <span aria-hidden="true">{{ sortierPfeil('prioritaet') }}</span>
                </button>
              </th>
              <th
                scope="col"
                :aria-sort="ariaSort('wunschtermin')"
              >
                <button
                  type="button"
                  class="sortier-knopf"
                  @click="sortiere('wunschtermin')"
                >
                  Wunschtermin
                  <span aria-hidden="true">{{ sortierPfeil('wunschtermin') }}</span>
                </button>
              </th>
              <th
                scope="col"
                :aria-sort="ariaSort('status')"
              >
                <button
                  type="button"
                  class="sortier-knopf"
                  @click="sortiere('status')"
                >
                  Status
                  <span aria-hidden="true">{{ sortierPfeil('status') }}</span>
                </button>
              </th>
              <th
                scope="col"
                class="aktion-spalte"
              >
                Aktion
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="auftrag in store.auftraege"
              :key="auftrag.auftragsnummer"
              :class="{ 'zeile--aktiv': store.detailNummer === auftrag.auftragsnummer }"
            >
              <td class="nummer">
                {{ auftrag.auftragsnummer }}
              </td>
              <td>{{ auftrag.labor.name }}</td>
              <td>{{ auftrag.verfahren_anzeige }}</td>
              <td>
                <span
                  class="marke"
                  :class="{ 'marke--express': auftrag.prioritaet === 'express' }"
                >
                  {{ auftrag.prioritaet_anzeige }}
                </span>
              </td>
              <td>{{ formatiereDatum(auftrag.wunschtermin) }}</td>
              <td>
                <span
                  class="marke marke--status"
                  :data-status="auftrag.status"
                >
                  {{ auftrag.status_anzeige }}
                </span>
              </td>
              <td class="aktion-spalte">
                <button
                  type="button"
                  class="knopf knopf--still zeilen-knopf"
                  :aria-label="`Auftrag ${auftrag.auftragsnummer} öffnen`"
                  @click="oeffnen(auftrag)"
                >
                  Öffnen
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="scroll-hinweis">
        Die Tabelle lässt sich seitlich scrollen.
      </p>

      <footer class="paginierung">
        <p class="treffer">
          {{ store.auftraege.length }} von {{ store.gesamt }} Aufträgen
        </p>
        <div class="seiten-knoepfe">
          <button
            type="button"
            class="knopf knopf--still"
            :disabled="store.vorherigeSeite === null || store.laedt"
            @click="seiteWechseln(-1)"
          >
            Zurück
          </button>
          <button
            type="button"
            class="knopf knopf--still"
            :disabled="store.naechsteSeite === null || store.laedt"
            @click="seiteWechseln(1)"
          >
            Weiter
          </button>
        </div>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.queue {
  display: grid;
  gap: var(--abstand-mittel);
  width: 100%;
}

.queue-kopf {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--abstand-klein);
}

h2 {
  margin: 0;
  font-size: 1.35rem;
}

.treffer {
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.875rem;
}

.filter {
  display: grid;
  gap: var(--abstand-mittel);
  padding: var(--abstand-mittel);
  background: var(--farbe-flaeche);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
}

.filter-status {
  margin: 0;
  padding: 0;
  border: 0;
}

.filter-status legend {
  margin-bottom: var(--abstand-klein);
  padding: 0;
  font-size: 0.875rem;
  font-weight: 600;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--abstand-klein);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  border: 1px solid var(--farbe-rahmen);
  border-radius: 999px;
  font-size: 0.875rem;
  cursor: pointer;
}

.chip--aktiv {
  border-color: var(--farbe-akzent);
  font-weight: 600;
}

.filter-felder {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: var(--abstand-mittel);
  align-items: end;
}

.feld {
  display: grid;
  gap: var(--abstand-klein);
}

.feld > label,
.feld--check > span {
  font-size: 0.875rem;
  font-weight: 600;
}

select,
input[type='search'] {
  width: 100%;
  padding: var(--abstand-klein) 0.75rem;
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-klein);
  background: var(--farbe-flaeche);
  color: var(--farbe-text);
  font: inherit;
}

.feld--check {
  display: flex;
  align-items: center;
  gap: var(--abstand-klein);
  font-size: 0.875rem;
}

.filter-fuss {
  display: flex;
  justify-content: flex-end;
}

.fehler-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--abstand-mittel);
  padding: var(--abstand-klein) 0.75rem;
  border-radius: var(--radius-klein);
  background: var(--farbe-fehler-flaeche);
  color: var(--farbe-fehler);
}

.fehler-text {
  margin: 0;
  font-size: 0.875rem;
}

.lade-hinweis {
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.875rem;
}

.leer {
  padding: var(--abstand-gross);
  background: var(--farbe-flaeche);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
  text-align: center;
}

.leer-titel {
  margin: 0 0 var(--abstand-klein);
  font-weight: 600;
}

.hinweis {
  margin: 0 0 var(--abstand-mittel);
  color: var(--farbe-text-gedaempft);
  font-size: 0.875rem;
}

.tabelle-rahmen {
  overflow-x: auto;
  background: var(--farbe-flaeche);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
}

.tabelle-rahmen[aria-busy='true'] {
  opacity: 0.6;
}

.tabelle {
  width: 100%;
  min-width: 46rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}

.tabelle th,
.tabelle td {
  padding: var(--abstand-klein) 0.75rem;
  text-align: left;
  border-bottom: 1px solid var(--farbe-rahmen);
}

.tabelle thead th {
  background: var(--farbe-hintergrund);
  color: var(--farbe-text-gedaempft);
  font-size: 0.8125rem;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
}

.tabelle tbody tr:last-child td {
  border-bottom: 0;
}

.zeile--aktiv td {
  background: var(--farbe-hintergrund);
}

.aktion-spalte {
  width: 1%;
  white-space: nowrap;
  text-align: right;
}

.zeilen-knopf {
  padding: 0.25rem 0.625rem;
  font-size: 0.875rem;
}

.sortier-knopf {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
}

.nummer {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
}

.marke {
  display: inline-block;
  padding: 0.125rem 0.5rem;
  border: 1px solid var(--farbe-rahmen);
  border-radius: 999px;
  font-size: 0.8125rem;
  white-space: nowrap;
}

.marke--express {
  background: var(--farbe-akzent);
  border-color: var(--farbe-akzent);
  color: var(--farbe-flaeche);
  font-weight: 600;
}

.scroll-hinweis {
  display: none;
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.8125rem;
}

.paginierung {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--abstand-mittel);
}

.seiten-knoepfe {
  display: flex;
  gap: var(--abstand-klein);
}

.knopf {
  padding: var(--abstand-klein) var(--abstand-mittel);
  border: 1px solid transparent;
  border-radius: var(--radius-klein);
  background: var(--farbe-akzent);
  color: var(--farbe-flaeche);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.knopf--still {
  background: var(--farbe-flaeche);
  border-color: var(--farbe-akzent);
  color: var(--farbe-akzent);
}

.knopf:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

@media (max-width: 720px) {
  .scroll-hinweis {
    display: block;
  }
}
</style>
