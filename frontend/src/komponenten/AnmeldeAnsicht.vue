<script setup lang="ts">
import { computed, ref } from 'vue'
import { DEMO_ZUGANG } from '@/config'
import { useSitzungStore } from '@/stores/sitzung'
import type { AnmeldeDaten } from '@/types/auth'

type Modus = 'anmelden' | 'registrieren'
type FeldName = 'benutzername' | 'passwort' | 'passwort_wiederholung'

const sitzung = useSitzungStore()

const modus = ref<Modus>('anmelden')
const benutzername = ref('')
const passwort = ref('')
const passwortWiederholung = ref('')
const lokaleFehler = ref<Record<string, string>>({})

const istRegistrierung = computed(() => modus.value === 'registrieren')

const ueberschrift = computed(() => (istRegistrierung.value ? 'Registrieren' : 'Anmelden'))

const absendeText = computed(() => {
  if (sitzung.laden) {
    return istRegistrierung.value ? 'Wird registriert …' : 'Wird angemeldet …'
  }
  return istRegistrierung.value ? 'Konto anlegen' : 'Jetzt anmelden'
})

/** Fehlertext am Feld: lokale Prüfung zuerst, danach die Meldung der API. */
function feldFehler(feld: FeldName): string {
  return lokaleFehler.value[feld] ?? sitzung.feldFehler[feld] ?? ''
}

function feldFehlerId(feld: FeldName): string {
  return `anmelde-${feld.replaceAll('_', '-')}-fehler`
}

function setzeModus(neu: Modus): void {
  if (neu === modus.value) return
  modus.value = neu
  lokaleFehler.value = {}
  sitzung.fehler = ''
  sitzung.feldFehler = {}
  passwort.value = ''
  passwortWiederholung.value = ''
}

/** Nur triviale Prüfungen – Passwortstärke und Namen prüft die API. */
function pruefeEingaben(): Record<string, string> {
  const fehler: Record<string, string> = {}
  if (benutzername.value.trim() === '') {
    fehler.benutzername = 'Bitte Benutzername eingeben.'
  }
  if (passwort.value === '') {
    fehler.passwort = 'Bitte Passwort eingeben.'
  }
  if (istRegistrierung.value) {
    if (passwortWiederholung.value === '') {
      fehler.passwort_wiederholung = 'Bitte Passwort wiederholen.'
    } else if (passwortWiederholung.value !== passwort.value) {
      fehler.passwort_wiederholung = 'Die Passwörter stimmen nicht überein.'
    }
  }
  return fehler
}

async function absenden(): Promise<void> {
  if (sitzung.laden) return

  lokaleFehler.value = {}
  const fehler = pruefeEingaben()
  if (Object.keys(fehler).length > 0) {
    lokaleFehler.value = fehler
    return
  }

  const daten: AnmeldeDaten = {
    benutzername: benutzername.value.trim(),
    passwort: passwort.value,
  }

  if (istRegistrierung.value) {
    await sitzung.registrieren({
      ...daten,
      passwort_wiederholung: passwortWiederholung.value,
    })
  } else {
    await sitzung.anmelden(daten)
  }
}

/** Füllt die Felder sichtbar und meldet in einem Zug mit dem Testkonto an. */
async function demoVerwenden(): Promise<void> {
  if (sitzung.laden) return

  setzeModus('anmelden')
  lokaleFehler.value = {}
  benutzername.value = DEMO_ZUGANG.benutzername
  passwort.value = DEMO_ZUGANG.passwort
  passwortWiederholung.value = ''

  await sitzung.anmelden({
    benutzername: DEMO_ZUGANG.benutzername,
    passwort: DEMO_ZUGANG.passwort,
  })
}
</script>

<template>
  <section
    class="anmeldung"
    aria-labelledby="anmeldung-titel"
  >
    <div class="kopf">
      <h2 id="anmeldung-titel">
        {{ ueberschrift }}
      </h2>
      <div
        class="umschalter"
        role="group"
        aria-label="Anmelden oder registrieren"
      >
        <button
          type="button"
          :aria-pressed="!istRegistrierung"
          @click="setzeModus('anmelden')"
        >
          Anmelden
        </button>
        <button
          type="button"
          :aria-pressed="istRegistrierung"
          @click="setzeModus('registrieren')"
        >
          Registrieren
        </button>
      </div>
    </div>

    <p
      v-if="sitzung.fehler"
      class="fehler-banner"
      role="alert"
    >
      {{ sitzung.fehler }}
    </p>

    <form
      class="formular"
      novalidate
      @submit.prevent="absenden"
    >
      <div class="feld">
        <label for="anmelde-benutzername">Benutzername</label>
        <input
          id="anmelde-benutzername"
          v-model="benutzername"
          type="text"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          :aria-invalid="feldFehler('benutzername') !== ''"
          :aria-describedby="
            feldFehler('benutzername') !== '' ? feldFehlerId('benutzername') : undefined
          "
        >
        <p
          v-if="feldFehler('benutzername')"
          :id="feldFehlerId('benutzername')"
          class="feld-fehler"
        >
          {{ feldFehler('benutzername') }}
        </p>
      </div>

      <div class="feld">
        <label for="anmelde-passwort">Passwort</label>
        <input
          id="anmelde-passwort"
          v-model="passwort"
          type="password"
          :autocomplete="istRegistrierung ? 'new-password' : 'current-password'"
          :aria-invalid="feldFehler('passwort') !== ''"
          :aria-describedby="feldFehler('passwort') !== '' ? feldFehlerId('passwort') : undefined"
        >
        <p
          v-if="feldFehler('passwort')"
          :id="feldFehlerId('passwort')"
          class="feld-fehler"
        >
          {{ feldFehler('passwort') }}
        </p>
      </div>

      <div
        v-if="istRegistrierung"
        class="feld"
      >
        <label for="anmelde-passwort-wiederholung">Passwort wiederholen</label>
        <input
          id="anmelde-passwort-wiederholung"
          v-model="passwortWiederholung"
          type="password"
          autocomplete="new-password"
          :aria-invalid="feldFehler('passwort_wiederholung') !== ''"
          :aria-describedby="
            feldFehler('passwort_wiederholung') !== ''
              ? feldFehlerId('passwort_wiederholung')
              : undefined
          "
        >
        <p
          v-if="feldFehler('passwort_wiederholung')"
          :id="feldFehlerId('passwort_wiederholung')"
          class="feld-fehler"
        >
          {{ feldFehler('passwort_wiederholung') }}
        </p>
      </div>

      <button
        class="knopf"
        type="submit"
        :disabled="sitzung.laden"
      >
        {{ absendeText }}
      </button>
    </form>

    <div class="demo">
      <p class="hinweis">
        Für die Demo steht ein fertiges Testkonto bereit.
      </p>
      <button
        class="knopf knopf--still"
        type="button"
        :disabled="sitzung.laden"
        @click="demoVerwenden"
      >
        Demo-Zugang verwenden
      </button>
    </div>
  </section>
</template>

<style scoped>
.anmeldung {
  width: 100%;
  max-width: 26rem;
  margin: 0 auto;
  padding: var(--abstand-gross);
  background: var(--farbe-flaeche);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
}

.kopf {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--abstand-mittel);
  margin-bottom: var(--abstand-mittel);
}

h2 {
  margin: 0;
  font-size: 1.25rem;
}

.umschalter {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  background: var(--farbe-hintergrund);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
}

.umschalter button {
  padding: var(--abstand-klein) var(--abstand-mittel);
  border: 0;
  border-radius: var(--radius-klein);
  background: transparent;
  color: var(--farbe-text-gedaempft);
  font: inherit;
  font-size: 0.875rem;
  cursor: pointer;
}

.umschalter button[aria-pressed='true'] {
  background: var(--farbe-akzent);
  color: var(--farbe-flaeche);
}

.fehler-banner {
  margin: 0 0 var(--abstand-mittel);
  padding: var(--abstand-klein) 0.75rem;
  border-radius: var(--radius-klein);
  background: var(--farbe-fehler-flaeche);
  color: var(--farbe-fehler);
  font-size: 0.875rem;
}

.formular {
  display: grid;
  gap: var(--abstand-mittel);
}

.feld {
  display: grid;
  gap: var(--abstand-klein);
}

label {
  font-size: 0.875rem;
  font-weight: 600;
}

input {
  width: 100%;
  padding: var(--abstand-klein) 0.75rem;
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-klein);
  background: var(--farbe-flaeche);
  color: var(--farbe-text);
  font: inherit;
}

input[aria-invalid='true'] {
  border-color: var(--farbe-fehler);
}

.feld-fehler {
  margin: 0;
  color: var(--farbe-fehler);
  font-size: 0.875rem;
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

.knopf:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.knopf--still {
  background: var(--farbe-flaeche);
  border-color: var(--farbe-akzent);
  color: var(--farbe-akzent);
}

.demo {
  display: grid;
  gap: var(--abstand-klein);
  margin-top: var(--abstand-gross);
  padding-top: var(--abstand-mittel);
  border-top: 1px solid var(--farbe-rahmen);
}

.hinweis {
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.875rem;
}
</style>
