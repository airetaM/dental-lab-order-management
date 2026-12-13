<script setup lang="ts">
import { ref, watch } from 'vue'
import { useSitzungStore } from '@/stores/sitzung'
import { useAuftraegeStore } from '@/stores/auftraege'
import AnmeldeAnsicht from '@/komponenten/AnmeldeAnsicht.vue'
import QueueAnsicht from '@/komponenten/QueueAnsicht.vue'
import AuftragDetail from '@/komponenten/AuftragDetail.vue'
import AuftragAnlegen from '@/komponenten/AuftragAnlegen.vue'

const sitzung = useSitzungStore()
const auftraege = useAuftraegeStore()

const anlegenOffen = ref(false)

// Detail und Formular sind nie gleichzeitig offen. Öffnet die Queue ein
// Detail, schließt das Formular; umgekehrt schließt das Formular das Detail.
watch(
  () => auftraege.detailNummer,
  (nummer) => {
    if (nummer !== null) anlegenOffen.value = false
  },
)

// Nach dem Abmelden beginnt die nächste Sitzung ohne offenes Formular.
watch(
  () => sitzung.istAngemeldet,
  (angemeldet) => {
    if (!angemeldet) anlegenOffen.value = false
  },
)

function formularUmschalten(): void {
  anlegenOffen.value = !anlegenOffen.value
  if (anlegenOffen.value) auftraege.detailSchliessen()
}

async function abmelden(): Promise<void> {
  await sitzung.abmelden()
}
</script>

<template>
  <div class="app">
    <header class="kopf">
      <div class="kopf-titel">
        <h1>Labor-Queue</h1>
        <p class="untertitel">
          Auftragsverwaltung für Dentallabore
        </p>
      </div>

      <div
        v-if="sitzung.istAngemeldet"
        class="konto"
      >
        <p class="konto-text">
          Angemeldet als
          <strong>{{ sitzung.benutzer?.benutzername }}</strong>
        </p>
        <div class="konto-aktionen">
          <button
            type="button"
            class="kopf-knopf"
            aria-controls="anlegen-panel"
            :aria-expanded="anlegenOffen"
            @click="formularUmschalten"
          >
            Auftrag anlegen
          </button>
          <button
            type="button"
            class="abmelden"
            :disabled="sitzung.laden"
            @click="abmelden"
          >
            Abmelden
          </button>
        </div>
      </div>
    </header>

    <main class="inhalt">
      <AnmeldeAnsicht v-if="!sitzung.istAngemeldet" />
      <template v-else>
        <QueueAnsicht class="queue-bereich" />
        <AuftragAnlegen
          v-if="anlegenOffen"
          class="anlegen-bereich"
          @schliessen="anlegenOffen = false"
        />
        <AuftragDetail
          v-else-if="auftraege.detailNummer !== null"
          class="detail-bereich"
        />
      </template>
    </main>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.kopf {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--abstand-mittel);
  width: 100%;
  max-width: 72rem;
  margin: 0 auto;
  padding: var(--abstand-gross) var(--abstand-gross) var(--abstand-mittel);
}

.kopf h1 {
  margin: 0;
  font-size: 1.75rem;
}

.untertitel {
  margin: var(--abstand-klein) 0 0;
  color: var(--farbe-text-gedaempft);
}

.konto {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--abstand-mittel);
}

.konto-aktionen {
  display: flex;
  flex-wrap: wrap;
  gap: var(--abstand-klein);
}

.konto-text {
  margin: 0;
  color: var(--farbe-text-gedaempft);
  font-size: 0.875rem;
}

.inhalt {
  display: flex;
  flex: 1;
  align-items: flex-start;
  justify-content: center;
  gap: var(--abstand-mittel);
  width: 100%;
  max-width: 72rem;
  margin: 0 auto;
  padding: var(--abstand-mittel) var(--abstand-gross) var(--abstand-gross);
}

.queue-bereich {
  flex: 1 1 34rem;
  min-width: 0;
}

.detail-bereich,
.anlegen-bereich {
  flex: 1 1 26rem;
  min-width: 0;
  max-width: 34rem;
}

.abmelden,
.kopf-knopf {
  padding: var(--abstand-klein) var(--abstand-mittel);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-klein);
  background: var(--farbe-flaeche);
  color: var(--farbe-text);
  font: inherit;
  cursor: pointer;
}

.kopf-knopf {
  border-color: var(--farbe-akzent);
  background: var(--farbe-akzent);
  color: var(--farbe-flaeche);
  font-weight: 600;
}

@media (max-width: 960px) {
  .inhalt {
    flex-direction: column;
    align-items: stretch;
  }

  .detail-bereich,
  .anlegen-bereich {
    max-width: none;
  }
}

@media (max-width: 480px) {
  .kopf,
  .inhalt {
    padding-right: var(--abstand-mittel);
    padding-left: var(--abstand-mittel);
  }
}
</style>
