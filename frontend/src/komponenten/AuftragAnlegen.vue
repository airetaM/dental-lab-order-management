<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useAuftraegeStore } from '@/stores/auftraege'
import {
  INDIKATION_OPTIONEN,
  MATERIAL_OPTIONEN,
  PRIORITAET_OPTIONEN,
  VERFAHREN_OPTIONEN,
} from '@/utils/auftragOptionen'
import type { NeuerAuftrag, Prioritaet } from '@/types/auftraege'

type FeldName =
  | 'labor'
  | 'indikation'
  | 'material'
  | 'verfahren'
  | 'zahnhilfe'
  | 'stl_mundsituation'
  | 'stl_konstruktion'
  | 'angulation_grad'
  | 'prioritaet'
  | 'wunschtermin'
  | 'kommentar'

const emit = defineEmits<{ schliessen: [] }>()

const store = useAuftraegeStore()

const labor = ref('')
const indikation = ref('')
const material = ref('')
const verfahren = ref('')
const zahnhilfe = ref('')
const stlMundsituation = ref('')
const stlKonstruktion = ref('')
const angulationGrad = ref('')
const prioritaet = ref<Prioritaet>('normal')
const wunschtermin = ref('')
const kommentar = ref('')

const lokaleFehler = ref<Record<string, string>>({})
const erfolg = ref('')

/** Angulation ist erst ein Thema, sobald eine Indikation gewählt ist. */
const zeigtAngulation = computed(() => indikation.value !== '')

const absendeText = computed(() =>
  store.anlegenLaedt ? 'Auftrag wird angelegt …' : 'Auftrag anlegen',
)

/** Fehlertext am Feld: lokale Prüfung zuerst, danach die Meldung der API. */
function feldFehler(feld: FeldName): string {
  return lokaleFehler.value[feld] ?? store.anlegenFeldFehler[feld] ?? ''
}

function feldFehlerId(feld: FeldName): string {
  return `anlegen-${feld.replaceAll('_', '-')}-fehler`
}

function feldFehlerAttribute(feld: FeldName): { 'aria-invalid': boolean; 'aria-describedby'?: string } {
  const text = feldFehler(feld)
  return text === ''
    ? { 'aria-invalid': false }
    : { 'aria-invalid': true, 'aria-describedby': feldFehlerId(feld) }
}

onMounted(() => {
  store.anlegenZuruecksetzen()
  if (store.labore.length === 0) void store.laboreLaden()
})

// Ohne Indikation gibt es auch keine Angulation; ein alter Wert würde sonst
// unsichtbar mitgesendet.
watch(indikation, (wert) => {
  if (wert === '') angulationGrad.value = ''
})

/** Nur triviale Prüfungen – Fachregeln prüft das Backend und meldet sie am Feld. */
function pruefeEingaben(): Record<string, string> {
  const fehler: Record<string, string> = {}

  if (labor.value === '') fehler.labor = 'Bitte Labor wählen.'
  if (indikation.value === '') fehler.indikation = 'Bitte Indikation wählen.'
  if (material.value === '') fehler.material = 'Bitte Material wählen.'
  if (verfahren.value === '') fehler.verfahren = 'Bitte Verfahren wählen.'
  if (stlKonstruktion.value.trim() === '') {
    fehler.stl_konstruktion = 'Bitte STL der Konstruktion angeben.'
  }

  if (wunschtermin.value === '') {
    fehler.wunschtermin = 'Bitte Wunschtermin angeben.'
  } else {
    const datum = new Date(`${wunschtermin.value}T00:00:00`)
    if (Number.isNaN(datum.getTime())) {
      fehler.wunschtermin = 'Bitte ein gültiges Datum angeben.'
    }
  }

  if (zeigtAngulation.value && angulationGrad.value.trim() !== '') {
    const grad = Number(angulationGrad.value)
    if (!Number.isInteger(grad) || grad < 0 || grad > 28) {
      fehler.angulation_grad = 'Bitte einen Wert zwischen 0 und 28 angeben.'
    }
  }

  return fehler
}

function leereEingaben(): void {
  labor.value = ''
  indikation.value = ''
  material.value = ''
  verfahren.value = ''
  zahnhilfe.value = ''
  stlMundsituation.value = ''
  stlKonstruktion.value = ''
  angulationGrad.value = ''
  prioritaet.value = 'normal'
  wunschtermin.value = ''
  kommentar.value = ''
}

async function absenden(): Promise<void> {
  if (store.anlegenLaedt) return

  erfolg.value = ''
  lokaleFehler.value = {}
  store.anlegenZuruecksetzen()

  const fehler = pruefeEingaben()
  if (Object.keys(fehler).length > 0) {
    lokaleFehler.value = fehler
    return
  }

  const daten: NeuerAuftrag = {
    labor: Number(labor.value),
    indikation: indikation.value,
    material: material.value,
    verfahren: verfahren.value,
    stl_mundsituation: stlMundsituation.value.trim(),
    stl_konstruktion: stlKonstruktion.value.trim(),
    zahnhilfe: zahnhilfe.value.trim(),
    angulation_grad:
      zeigtAngulation.value && angulationGrad.value.trim() !== ''
        ? Number(angulationGrad.value)
        : null,
    prioritaet: prioritaet.value,
    wunschtermin: wunschtermin.value,
    kommentar: kommentar.value.trim(),
  }

  const neu = await store.anlegen(daten)
  if (neu === null) return

  leereEingaben()
  erfolg.value = `Auftrag ${neu.auftragsnummer} wurde angelegt.`
}

function schliessen(): void {
  store.anlegenZuruecksetzen()
  emit('schliessen')
}
</script>

<template>
  <section
    id="anlegen-panel"
    class="anlegen"
    aria-labelledby="anlegen-titel"
  >
    <div class="anlegen-kopf">
      <h2 id="anlegen-titel">
        Auftrag anlegen
      </h2>
      <button
        type="button"
        class="knopf knopf--still"
        @click="schliessen"
      >
        Schließen
      </button>
    </div>

    <p
      v-if="store.anlegenFehler"
      class="fehler-banner"
      role="alert"
    >
      {{ store.anlegenFehler }}
    </p>

    <p
      v-if="erfolg"
      class="erfolg-banner"
      role="status"
    >
      {{ erfolg }}
    </p>

    <form
      class="formular"
      novalidate
      @submit.prevent="absenden"
    >
      <p class="hinweis pflicht-hinweis">
        Mit
        <span aria-hidden="true">*</span>
        gekennzeichnete Felder sind Pflichtfelder.
      </p>

      <div class="feld">
        <label for="anlegen-labor">
          Labor
          <span
            class="pflicht"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="anlegen-labor"
          v-model="labor"
          required
          v-bind="feldFehlerAttribute('labor')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="eintrag in store.labore"
            :key="eintrag.id"
            :value="String(eintrag.id)"
          >
            {{ eintrag.name }} ({{ eintrag.kundennummer }})
          </option>
        </select>
        <p
          v-if="store.labore.length === 0"
          class="hinweis"
        >
          Labore werden geladen …
        </p>
        <p
          v-if="feldFehler('labor')"
          :id="feldFehlerId('labor')"
          class="feld-fehler"
        >
          {{ feldFehler('labor') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-indikation">
          Indikation
          <span
            class="pflicht"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="anlegen-indikation"
          v-model="indikation"
          required
          v-bind="feldFehlerAttribute('indikation')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="option in INDIKATION_OPTIONEN"
            :key="option.wert"
            :value="option.wert"
          >
            {{ option.anzeige }}
          </option>
        </select>
        <p
          v-if="feldFehler('indikation')"
          :id="feldFehlerId('indikation')"
          class="feld-fehler"
        >
          {{ feldFehler('indikation') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-material">
          Material
          <span
            class="pflicht"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="anlegen-material"
          v-model="material"
          required
          v-bind="feldFehlerAttribute('material')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="option in MATERIAL_OPTIONEN"
            :key="option.wert"
            :value="option.wert"
          >
            {{ option.anzeige }}
          </option>
        </select>
        <p
          v-if="feldFehler('material')"
          :id="feldFehlerId('material')"
          class="feld-fehler"
        >
          {{ feldFehler('material') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-verfahren">
          Verfahren
          <span
            class="pflicht"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="anlegen-verfahren"
          v-model="verfahren"
          required
          v-bind="feldFehlerAttribute('verfahren')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="option in VERFAHREN_OPTIONEN"
            :key="option.wert"
            :value="option.wert"
          >
            {{ option.anzeige }}
          </option>
        </select>
        <p
          v-if="feldFehler('verfahren')"
          :id="feldFehlerId('verfahren')"
          class="feld-fehler"
        >
          {{ feldFehler('verfahren') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-zahnhilfe">Zahnhilfe</label>
        <input
          id="anlegen-zahnhilfe"
          v-model="zahnhilfe"
          type="text"
          maxlength="160"
          v-bind="feldFehlerAttribute('zahnhilfe')"
        >
        <p
          v-if="feldFehler('zahnhilfe')"
          :id="feldFehlerId('zahnhilfe')"
          class="feld-fehler"
        >
          {{ feldFehler('zahnhilfe') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-stl-mundsituation">STL Mundsituation</label>
        <input
          id="anlegen-stl-mundsituation"
          v-model="stlMundsituation"
          type="text"
          maxlength="200"
          v-bind="feldFehlerAttribute('stl_mundsituation')"
        >
        <p
          v-if="feldFehler('stl_mundsituation')"
          :id="feldFehlerId('stl_mundsituation')"
          class="feld-fehler"
        >
          {{ feldFehler('stl_mundsituation') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-stl-konstruktion">
          STL Konstruktion
          <span
            class="pflicht"
            aria-hidden="true"
          >*</span>
        </label>
        <input
          id="anlegen-stl-konstruktion"
          v-model="stlKonstruktion"
          type="text"
          maxlength="200"
          required
          v-bind="feldFehlerAttribute('stl_konstruktion')"
        >
        <p
          v-if="feldFehler('stl_konstruktion')"
          :id="feldFehlerId('stl_konstruktion')"
          class="feld-fehler"
        >
          {{ feldFehler('stl_konstruktion') }}
        </p>
      </div>

      <div
        v-if="zeigtAngulation"
        class="feld"
      >
        <label for="anlegen-angulation-grad">Angulation in Grad</label>
        <input
          id="anlegen-angulation-grad"
          v-model="angulationGrad"
          type="number"
          min="0"
          max="28"
          step="1"
          inputmode="numeric"
          v-bind="feldFehlerAttribute('angulation_grad')"
        >
        <p class="hinweis">
          Optional, 0 bis 28°. Ob sie zulässig ist, entscheidet die API.
        </p>
        <p
          v-if="feldFehler('angulation_grad')"
          :id="feldFehlerId('angulation_grad')"
          class="feld-fehler"
        >
          {{ feldFehler('angulation_grad') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-prioritaet">Priorität</label>
        <select
          id="anlegen-prioritaet"
          v-model="prioritaet"
          v-bind="feldFehlerAttribute('prioritaet')"
        >
          <option
            v-for="option in PRIORITAET_OPTIONEN"
            :key="option.wert"
            :value="option.wert"
          >
            {{ option.anzeige }}
          </option>
        </select>
        <p
          v-if="feldFehler('prioritaet')"
          :id="feldFehlerId('prioritaet')"
          class="feld-fehler"
        >
          {{ feldFehler('prioritaet') }}
        </p>
      </div>

      <div class="feld">
        <label for="anlegen-wunschtermin">
          Wunschtermin
          <span
            class="pflicht"
            aria-hidden="true"
          >*</span>
        </label>
        <input
          id="anlegen-wunschtermin"
          v-model="wunschtermin"
          type="date"
          required
          v-bind="feldFehlerAttribute('wunschtermin')"
        >
        <p
          v-if="feldFehler('wunschtermin')"
          :id="feldFehlerId('wunschtermin')"
          class="feld-fehler"
        >
          {{ feldFehler('wunschtermin') }}
        </p>
      </div>

      <div class="feld feld--breit">
        <label for="anlegen-kommentar">Kommentar</label>
        <textarea
          id="anlegen-kommentar"
          v-model="kommentar"
          rows="3"
          maxlength="500"
          v-bind="feldFehlerAttribute('kommentar')"
        />
        <p
          v-if="feldFehler('kommentar')"
          :id="feldFehlerId('kommentar')"
          class="feld-fehler"
        >
          {{ feldFehler('kommentar') }}
        </p>
      </div>

      <div class="aktionen">
        <button
          type="submit"
          class="knopf"
          :disabled="store.anlegenLaedt"
        >
          {{ absendeText }}
        </button>
        <button
          type="button"
          class="knopf knopf--still"
          :disabled="store.anlegenLaedt"
          @click="schliessen"
        >
          Abbrechen
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.anlegen {
  display: grid;
  gap: var(--abstand-mittel);
  width: 100%;
  padding: var(--abstand-mittel);
  background: var(--farbe-flaeche);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
}

.anlegen-kopf {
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

.formular {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: var(--abstand-mittel);
}

.feld {
  display: grid;
  gap: var(--abstand-klein);
  align-content: start;
}

.feld--breit {
  grid-column: 1 / -1;
}

label {
  font-size: 0.875rem;
  font-weight: 600;
}

.pflicht {
  color: var(--farbe-fehler);
}

.pflicht-hinweis {
  grid-column: 1 / -1;
  margin: 0;
}

select,
input,
textarea {
  width: 100%;
  padding: var(--abstand-klein) 0.75rem;
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-klein);
  background: var(--farbe-flaeche);
  color: var(--farbe-text);
  font: inherit;
}

textarea {
  resize: vertical;
}

select[aria-invalid='true'],
input[aria-invalid='true'],
textarea[aria-invalid='true'] {
  border-color: var(--farbe-fehler);
}

.feld-fehler {
  margin: 0;
  color: var(--farbe-fehler);
  font-size: 0.875rem;
}

.hinweis {
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.8125rem;
}

.fehler-banner,
.erfolg-banner {
  margin: 0;
  padding: var(--abstand-klein) 0.75rem;
  border-radius: var(--radius-klein);
  font-size: 0.875rem;
}

.fehler-banner {
  background: var(--farbe-fehler-flaeche);
  color: var(--farbe-fehler);
}

.erfolg-banner {
  background: #eef7ee;
  color: #1e6b2f;
}

.aktionen {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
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

@media (max-width: 480px) {
  .anlegen {
    padding: var(--abstand-mittel) var(--abstand-klein);
  }
}
</style>
