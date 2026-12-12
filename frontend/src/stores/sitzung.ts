import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as api from '@/api/auth'
import { ApiFehler, fehleranzeige, registriereSitzungsende, tokenSpeicher } from '@/api/client'
import type { AnmeldeDaten, Benutzer } from '@/types/auth'

/**
 * Sitzung: Token, angemeldeter Nutzer und die Auth-Aktionen.
 * Das Token liegt unter `laborqueue.token` im `localStorage` und wird beim
 * Anlegen des Stores von dort gelesen.
 */
export const useSitzungStore = defineStore('sitzung', () => {
  const token = ref<string | null>(tokenSpeicher.lies())
  const benutzer = ref<Benutzer | null>(null)
  const laden = ref(false)
  const fehler = ref('')
  const feldFehler = ref<Record<string, string>>({})

  const istAngemeldet = computed(() => token.value !== null && benutzer.value !== null)

  function uebernehmen(e: unknown): void {
    const anzeige = fehleranzeige(e)
    fehler.value = anzeige.meldung
    feldFehler.value = anzeige.felder
  }

  function zuruecksetzen(): void {
    token.value = null
    benutzer.value = null
    fehler.value = ''
    feldFehler.value = {}
    tokenSpeicher.loesche()
  }

  // Ein 401 (abgelaufenes oder ungültiges Token) beendet die Sitzung.
  registriereSitzungsende(zuruecksetzen)

  async function anmelden(daten: AnmeldeDaten): Promise<boolean> {
    laden.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      const sitzung = await api.anmelden(daten)
      tokenSpeicher.schreibe(sitzung.token)
      token.value = sitzung.token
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
      token.value = sitzung.token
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
      if (token.value !== null) {
        await api.abmelden()
      }
    } catch {
      // Die Abmeldung im Browser darf nicht an einer Serverantwort scheitern.
    } finally {
      zuruecksetzen()
    }
  }

  /** Lädt den Nutzer zum gespeicherten Token, z. B. nach einem Neuladen der Seite. */
  async function kontoLaden(): Promise<void> {
    if (token.value === null) return
    laden.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      const antwort = await api.ladeIch()
      benutzer.value = antwort.benutzer
    } catch (e: unknown) {
      if (e instanceof ApiFehler && e.istSitzungAbgelaufen) {
        zuruecksetzen()
      } else {
        uebernehmen(e)
      }
    } finally {
      laden.value = false
    }
  }

  return {
    token,
    benutzer,
    laden,
    fehler,
    feldFehler,
    istAngemeldet,
    anmelden,
    registrieren,
    abmelden,
    kontoLaden,
    zuruecksetzen,
  }
})
