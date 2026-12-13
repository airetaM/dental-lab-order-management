<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAuftraegeStore } from '@/stores/auftraege'
import { formatiereDatum, formatiereZeitpunkt } from '@/utils/datum'
import { STATUS_REIHENFOLGE } from '@/utils/status'
import type { Status, StatusEreignis } from '@/types/auftraege'

type FeldName = 'status' | 'kommentar'

const store = useAuftraegeStore()

const auftrag = computed(() => store.ausgewaehlt)

const zielStatus = ref<Status | ''>('')
const kommentar = ref('')
const lokalFehler = ref<Record<string, string>>({})
const erfolg = ref('')

/**
 * Anzeigetexte der Status stammen aus der API: aus der aktuellen Detail-Antwort,
 * ihrem Ereignisverlauf und den Zeilen der Queue. So pflegt das Frontend keine
 * zweite Label-Liste.
 */
const statusAnzeigen = ref<Record<string, string>>({})

function merkeAnzeige(status: Status, anzeige: string): void {
  if (anzeige !== '') statusAnzeigen.value[status] = anzeige
}

watch(
  () => store.auftraege,
  (zeilen) => {
    for (const zeile of zeilen) merkeAnzeige(zeile.status, zeile.status_anzeige)
  },
  { immediate: true },
)

watch(
  () => store.ausgewaehlt,
  (detail) => {
    if (!detail) return
    merkeAnzeige(detail.status, detail.status_anzeige)
    for (const ereignis of detail.ereignisse) {
      merkeAnzeige(ereignis.nach_status, ereignis.nach_status_anzeige)
      if (ereignis.von_status !== '') {
        merkeAnzeige(ereignis.von_status, ereignis.von_status_anzeige)
      }
    }
  },
  { immediate: true },
)

// Beim Wechsel auf einen anderen Auftrag beginnt das Formular leer.
watch(
  () => store.detailNummer,
  () => {
    zielStatus.value = ''
    kommentar.value = ''
    lokalFehler.value = {}
    erfolg.value = ''
  },
)

/**
 * Alle Status außer dem aktuellen. Welche Übergänge tatsächlich erlaubt sind,
 * entscheidet das Backend – hier steht keine Übergangstabelle.
 */
const zielOptionen = computed(() =>
  STATUS_REIHENFOLGE.filter((status) => status !== auftrag.value?.status).map((status) => ({
    wert: status,
    anzeige: statusAnzeigen.value[status] ?? status,
  })),
)

const hatFeldFehler = computed(() => Object.keys(store.detailFeldFehler).length > 0)

const angulation = computed(() => {
  const wert = auftrag.value?.angulation_grad
  return wert === null || wert === undefined ? '–' : `${wert}°`
})

function feldFehler(feld: FeldName): string {
  return lokalFehler.value[feld] ?? store.detailFeldFehler[feld] ?? ''
}

function feldFehlerId(feld: FeldName): string {
  return `detail-${feld}-fehler`
}

function oderStrich(wert: string): string {
  const bereinigt = wert.trim()
  return bereinigt === '' ? '–' : bereinigt
}

function ereignisTitel(ereignis: StatusEreignis): string {
  return ereignis.von_status_anzeige === ''
    ? ereignis.nach_status_anzeige
    : `${ereignis.von_status_anzeige} → ${ereignis.nach_status_anzeige}`
}

function erneutVersuchen(): void {
  if (store.detailNummer === null) return
  void store.detailLaden(store.detailNummer)
}

async function absenden(): Promise<void> {
  const aktuell = auftrag.value
  if (!aktuell) return

  erfolg.value = ''
  lokalFehler.value = {}
  if (zielStatus.value === '') {
    lokalFehler.value = { status: 'Bitte Zielstatus wählen.' }
    return
  }

  const geklappt = await store.statusWechseln(
    aktuell.auftragsnummer,
    zielStatus.value,
    kommentar.value.trim(),
  )

  if (geklappt) {
    erfolg.value = 'Status gewechselt.'
    zielStatus.value = ''
    kommentar.value = ''
  }
}
</script>

<template>
  <section
    class="detail"
    aria-labelledby="detail-titel"
  >
    <div class="detail-kopf">
      <h2 id="detail-titel">
        Auftrag {{ store.detailNummer }}
      </h2>
      <button
        type="button"
        class="knopf knopf--still"
        @click="store.detailSchliessen()"
      >
        Schließen
      </button>
    </div>

    <p
      v-if="store.detailLaedt && !auftrag"
      class="zustand"
      role="status"
    >
      Auftrag wird geladen …
    </p>

    <div
      v-else-if="store.detailFehler && !auftrag"
      class="zustand zustand--fehler"
      role="alert"
    >
      <p class="zustand-text">
        {{ store.detailFehler }}
      </p>
      <button
        type="button"
        class="knopf knopf--still"
        :disabled="store.detailLaedt"
        @click="erneutVersuchen"
      >
        Erneut versuchen
      </button>
    </div>

    <template v-else-if="auftrag">
      <section
        class="abschnitt"
        aria-labelledby="detail-kopfdaten-titel"
      >
        <h3 id="detail-kopfdaten-titel">
          Kopfdaten
        </h3>
        <dl class="daten">
          <div>
            <dt>Labor</dt>
            <dd>
              {{ auftrag.labor.name }}
              <span class="gedaempft">({{ auftrag.labor.kundennummer }})</span>
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span
                class="marke"
                :data-status="auftrag.status"
              >
                {{ auftrag.status_anzeige }}
              </span>
            </dd>
          </div>
          <div>
            <dt>Priorität</dt>
            <dd>
              <span
                class="marke"
                :class="{ 'marke--express': auftrag.prioritaet === 'express' }"
              >
                {{ auftrag.prioritaet_anzeige }}
              </span>
            </dd>
          </div>
          <div>
            <dt>Wunschtermin</dt>
            <dd>{{ formatiereDatum(auftrag.wunschtermin) }}</dd>
          </div>
          <div>
            <dt>Indikation</dt>
            <dd>{{ auftrag.indikation_anzeige }}</dd>
          </div>
          <div>
            <dt>Material</dt>
            <dd>{{ auftrag.material_anzeige }}</dd>
          </div>
          <div>
            <dt>Verfahren</dt>
            <dd>{{ auftrag.verfahren_anzeige }}</dd>
          </div>
          <div>
            <dt>Zahnhilfe</dt>
            <dd>{{ oderStrich(auftrag.zahnhilfe) }}</dd>
          </div>
          <div>
            <dt>STL Mundsituation</dt>
            <dd>{{ oderStrich(auftrag.stl_mundsituation) }}</dd>
          </div>
          <div>
            <dt>STL Konstruktion</dt>
            <dd>{{ oderStrich(auftrag.stl_konstruktion) }}</dd>
          </div>
          <div>
            <dt>Angulation</dt>
            <dd>{{ angulation }}</dd>
          </div>
          <div class="daten--breit">
            <dt>Kommentar</dt>
            <dd>{{ oderStrich(auftrag.kommentar) }}</dd>
          </div>
          <div>
            <dt>Angelegt</dt>
            <dd>{{ formatiereZeitpunkt(auftrag.erstellt_am) }}</dd>
          </div>
          <div>
            <dt>Geändert</dt>
            <dd>{{ formatiereZeitpunkt(auftrag.geaendert_am) }}</dd>
          </div>
          <div v-if="auftrag.abgeschlossen_am">
            <dt>Abgeschlossen</dt>
            <dd>{{ formatiereZeitpunkt(auftrag.abgeschlossen_am) }}</dd>
          </div>
        </dl>
      </section>

      <section
        class="abschnitt"
        aria-labelledby="detail-verlauf-titel"
      >
        <h3 id="detail-verlauf-titel">
          Ereignisverlauf
        </h3>
        <p
          v-if="auftrag.ereignisse.length === 0"
          class="gedaempft"
        >
          Noch keine Ereignisse.
        </p>
        <ol
          v-else
          class="verlauf"
        >
          <li
            v-for="ereignis in auftrag.ereignisse"
            :key="ereignis.id"
            class="verlauf-eintrag"
          >
            <p class="verlauf-titel">
              {{ ereignisTitel(ereignis) }}
            </p>
            <p class="verlauf-zeit">
              {{ formatiereZeitpunkt(ereignis.erstellt_am) }}
            </p>
            <p
              v-if="ereignis.kommentar"
              class="verlauf-kommentar"
            >
              {{ ereignis.kommentar }}
            </p>
          </li>
        </ol>
      </section>

      <section
        class="abschnitt"
        aria-labelledby="detail-wechsel-titel"
      >
        <h3 id="detail-wechsel-titel">
          Status wechseln
        </h3>

        <p
          v-if="store.detailFehler && !hatFeldFehler"
          class="fehler-banner"
          role="alert"
        >
          {{ store.detailFehler }}
        </p>

        <p
          v-if="erfolg"
          class="erfolg"
          role="status"
        >
          {{ erfolg }}
        </p>

        <form
          class="wechsel-form"
          novalidate
          @submit.prevent="absenden"
        >
          <div class="feld">
            <label for="detail-zielstatus">Neuer Status</label>
            <select
              id="detail-zielstatus"
              v-model="zielStatus"
              :aria-invalid="feldFehler('status') !== ''"
              :aria-describedby="feldFehler('status') !== '' ? feldFehlerId('status') : undefined"
            >
              <option value="">
                Bitte wählen …
              </option>
              <option
                v-for="option in zielOptionen"
                :key="option.wert"
                :value="option.wert"
              >
                {{ option.anzeige }}
              </option>
            </select>
            <p
              v-if="feldFehler('status')"
              :id="feldFehlerId('status')"
              class="feld-fehler"
            >
              {{ feldFehler('status') }}
            </p>
          </div>

          <div class="feld">
            <label for="detail-kommentar">Kommentar</label>
            <textarea
              id="detail-kommentar"
              v-model="kommentar"
              rows="3"
              :aria-invalid="feldFehler('kommentar') !== ''"
              :aria-describedby="
                feldFehler('kommentar') !== '' ? feldFehlerId('kommentar') : undefined
              "
            />
            <p
              v-if="feldFehler('kommentar')"
              :id="feldFehlerId('kommentar')"
              class="feld-fehler"
            >
              {{ feldFehler('kommentar') }}
            </p>
          </div>

          <button
            type="submit"
            class="knopf"
            :disabled="store.wechselt"
          >
            {{ store.wechselt ? 'Wird gespeichert …' : 'Status wechseln' }}
          </button>
        </form>

        <p class="hinweis">
          Ob ein Wechsel erlaubt ist, entscheidet der Server.
        </p>
      </section>
    </template>
  </section>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--abstand-mittel);
  width: 100%;
  padding: var(--abstand-mittel);
  background: var(--farbe-flaeche);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
}

.detail-kopf {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--abstand-klein);
}

h2 {
  margin: 0;
  font-size: 1.35rem;
  font-variant-numeric: tabular-nums;
}

h3 {
  margin: 0 0 var(--abstand-klein);
  font-size: 1rem;
}

.zustand {
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.875rem;
}

.zustand--fehler {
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

.zustand-text {
  margin: 0;
}

.abschnitt {
  padding-top: var(--abstand-mittel);
  border-top: 1px solid var(--farbe-rahmen);
}

.daten {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: var(--abstand-klein) var(--abstand-mittel);
  margin: 0;
}

.daten > div {
  display: grid;
  gap: 0.125rem;
}

.daten dt {
  color: var(--farbe-text-gedaempft);
  font-size: 0.8125rem;
}

.daten dd {
  margin: 0;
}

.daten--breit {
  grid-column: 1 / -1;
}

.gedaempft {
  color: var(--farbe-text-gedaempft);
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

.verlauf {
  display: grid;
  gap: var(--abstand-klein);
  margin: 0;
  padding: 0;
  list-style: none;
}

.verlauf-eintrag {
  padding: var(--abstand-klein) 0.75rem;
  border-left: 3px solid var(--farbe-akzent);
  background: var(--farbe-hintergrund);
  border-radius: 0 var(--radius-klein) var(--radius-klein) 0;
}

.verlauf-titel {
  margin: 0;
  font-weight: 600;
}

.verlauf-zeit {
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.8125rem;
}

.verlauf-kommentar {
  margin: var(--abstand-klein) 0 0;
  font-size: 0.875rem;
}

.fehler-banner {
  margin: 0 0 var(--abstand-mittel);
  padding: var(--abstand-klein) 0.75rem;
  border-radius: var(--radius-klein);
  background: var(--farbe-fehler-flaeche);
  color: var(--farbe-fehler);
  font-size: 0.875rem;
}

.erfolg {
  margin: 0 0 var(--abstand-mittel);
  font-size: 0.875rem;
  font-weight: 600;
}

.wechsel-form {
  display: grid;
  gap: var(--abstand-mittel);
}

.feld {
  display: grid;
  gap: var(--abstand-klein);
}

.feld > label {
  font-size: 0.875rem;
  font-weight: 600;
}

select,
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

.feld-fehler {
  margin: 0;
  color: var(--farbe-fehler);
  font-size: 0.8125rem;
}

.hinweis {
  margin: var(--abstand-klein) 0 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.8125rem;
}

.knopf {
  justify-self: start;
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
</style>
