<script setup lang="ts">
import { useSitzungStore } from '@/stores/sitzung'
import AnmeldeAnsicht from '@/komponenten/AnmeldeAnsicht.vue'
import QueueAnsicht from '@/komponenten/QueueAnsicht.vue'

const sitzung = useSitzungStore()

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
        <button
          type="button"
          class="abmelden"
          :disabled="sitzung.laden"
          @click="abmelden"
        >
          Abmelden
        </button>
      </div>
    </header>

    <main class="inhalt">
      <AnmeldeAnsicht v-if="!sitzung.istAngemeldet" />
      <QueueAnsicht v-else />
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
  align-items: center;
  gap: var(--abstand-mittel);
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
  width: 100%;
  max-width: 72rem;
  margin: 0 auto;
  padding: var(--abstand-mittel) var(--abstand-gross) var(--abstand-gross);
}

.abmelden {
  padding: var(--abstand-klein) var(--abstand-mittel);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-klein);
  background: var(--farbe-flaeche);
  color: var(--farbe-text);
  font: inherit;
  cursor: pointer;
}

@media (max-width: 480px) {
  .kopf,
  .inhalt {
    padding-right: var(--abstand-mittel);
    padding-left: var(--abstand-mittel);
  }
}
</style>
