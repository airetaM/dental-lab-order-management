<script setup lang="ts">
import { useSitzungStore } from '@/stores/sitzung'
import AnmeldeAnsicht from '@/komponenten/AnmeldeAnsicht.vue'

const sitzung = useSitzungStore()

async function abmelden(): Promise<void> {
  await sitzung.abmelden()
}
</script>

<template>
  <div class="app">
    <header class="kopf">
      <h1>Labor-Queue</h1>
      <p class="untertitel">
        Auftragsverwaltung für Dentallabore
      </p>
    </header>

    <main class="inhalt">
      <AnmeldeAnsicht v-if="!sitzung.istAngemeldet" />

      <section
        v-else
        class="angemeldet"
        aria-labelledby="angemeldet-titel"
      >
        <h2 id="angemeldet-titel">
          Angemeldet
        </h2>
        <p>
          Angemeldet als
          <strong>{{ sitzung.benutzer?.benutzername }}</strong>.
        </p>
        <p class="hinweis">
          Die Queue-Ansicht folgt im nächsten Schritt.
        </p>
        <button
          type="button"
          class="abmelden"
          :disabled="sitzung.laden"
          @click="abmelden"
        >
          Abmelden
        </button>
      </section>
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
  width: 100%;
  max-width: 60rem;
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

.inhalt {
  display: flex;
  flex: 1;
  align-items: flex-start;
  justify-content: center;
  width: 100%;
  max-width: 60rem;
  margin: 0 auto;
  padding: var(--abstand-mittel) var(--abstand-gross) var(--abstand-gross);
}

.angemeldet {
  width: 100%;
  max-width: 26rem;
  padding: var(--abstand-gross);
  background: var(--farbe-flaeche);
  border: 1px solid var(--farbe-rahmen);
  border-radius: var(--radius-mittel);
}

.angemeldet h2 {
  margin: 0 0 var(--abstand-klein);
  font-size: 1.25rem;
}

.angemeldet p {
  margin: 0 0 var(--abstand-klein);
}

.hinweis {
  color: var(--farbe-text-gedaempft);
  font-size: 0.875rem;
}

.abmelden {
  margin-top: var(--abstand-mittel);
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
