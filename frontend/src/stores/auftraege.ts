import { computed, reactive, ref } from 'vue'
import { defineStore } from 'pinia'
import * as api from '@/api/auftraege'
import { fehleranzeige } from '@/api/client'
import { ladeKennzahlen } from '@/api/kennzahlen'
import { ladeLabore } from '@/api/labore'
import type {
  Auftrag,
  AuftragDetail,
  AuftragFilter,
  Kennzahlen,
  NeuerAuftrag,
  Status,
} from '@/types/auftraege'
import type { Labor } from '@/types/labor'

function leererFilter(): AuftragFilter {
  return {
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
  }
}

/**
 * Aufträge: Liste mit Filtern und Paginierung, Detail, Anlegen und Statuswechsel.
 * Kennzahlen und Labore werden ebenfalls hier geladen, damit Ansichten keinen
 * direkten API-Zugriff brauchen.
 */
export const useAuftraegeStore = defineStore('auftraege', () => {
  const auftraege = ref<Auftrag[]>([])
  const gesamt = ref(0)
  const naechsteSeite = ref<string | null>(null)
  const vorherigeSeite = ref<string | null>(null)
  const ausgewaehlt = ref<AuftragDetail | null>(null)
  const kennzahlen = ref<Kennzahlen | null>(null)
  const labore = ref<Labor[]>([])

  const filter = reactive<AuftragFilter>(leererFilter())

  const laedt = ref(false)
  const fehler = ref('')
  const feldFehler = ref<Record<string, string>>({})

  const hatAuftraege = computed(() => auftraege.value.length > 0)
  const istLeer = computed(
    () => !laedt.value && fehler.value === '' && auftraege.value.length === 0,
  )

  function uebernehmen(e: unknown): void {
    const anzeige = fehleranzeige(e)
    fehler.value = anzeige.meldung
    feldFehler.value = anzeige.felder
  }

  /**
   * Lädt die Queue. Mit `neuerFilter` werden die aktuellen Filter vollständig
   * ersetzt; ohne Argument gelten die gespeicherten Filter.
   */
  async function laden(neuerFilter?: AuftragFilter): Promise<void> {
    if (neuerFilter !== undefined) {
      Object.assign(filter, leererFilter(), neuerFilter)
    }
    laedt.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      const antwort = await api.ladeAuftraege({ ...filter })
      auftraege.value = antwort.results
      gesamt.value = antwort.count
      naechsteSeite.value = antwort.next
      vorherigeSeite.value = antwort.previous
    } catch (e: unknown) {
      auftraege.value = []
      gesamt.value = 0
      naechsteSeite.value = null
      vorherigeSeite.value = null
      uebernehmen(e)
    } finally {
      laedt.value = false
    }
  }

  /** Lädt einen Auftrag mit Ereignisverlauf. */
  async function detailLaden(auftragsnummer: string): Promise<void> {
    laedt.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      ausgewaehlt.value = await api.ladeAuftrag(auftragsnummer)
    } catch (e: unknown) {
      ausgewaehlt.value = null
      uebernehmen(e)
    } finally {
      laedt.value = false
    }
  }

  /** Legt einen Auftrag an. Liefert den neuen Auftrag oder `null` bei Fehlern. */
  async function anlegen(daten: NeuerAuftrag): Promise<AuftragDetail | null> {
    laedt.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      const auftrag = await api.legeAuftragAn(daten)
      ausgewaehlt.value = auftrag
      await Promise.all([laden(), kennzahlenLaden()])
      return auftrag
    } catch (e: unknown) {
      uebernehmen(e)
      return null
    } finally {
      laedt.value = false
    }
  }

  /** Wechselt den Status. Liefert `true` bei Erfolg, sonst `false`. */
  async function statusWechseln(
    auftragsnummer: string,
    status: Status,
    kommentar = '',
  ): Promise<boolean> {
    laedt.value = true
    fehler.value = ''
    feldFehler.value = {}
    try {
      ausgewaehlt.value = await api.wechsleStatus(auftragsnummer, status, kommentar)
      await Promise.all([laden(), kennzahlenLaden()])
      return true
    } catch (e: unknown) {
      uebernehmen(e)
      return false
    } finally {
      laedt.value = false
    }
  }

  async function kennzahlenLaden(): Promise<void> {
    try {
      kennzahlen.value = await ladeKennzahlen()
    } catch (e: unknown) {
      uebernehmen(e)
    }
  }

  async function laboreLaden(): Promise<void> {
    try {
      const antwort = await ladeLabore()
      labore.value = antwort.results
    } catch (e: unknown) {
      uebernehmen(e)
    }
  }

  function zuruecksetzen(): void {
    auftraege.value = []
    gesamt.value = 0
    naechsteSeite.value = null
    vorherigeSeite.value = null
    ausgewaehlt.value = null
    kennzahlen.value = null
    labore.value = []
    Object.assign(filter, leererFilter())
    laedt.value = false
    fehler.value = ''
    feldFehler.value = {}
  }

  return {
    auftraege,
    gesamt,
    naechsteSeite,
    vorherigeSeite,
    ausgewaehlt,
    kennzahlen,
    labore,
    filter,
    laedt,
    fehler,
    feldFehler,
    hatAuftraege,
    istLeer,
    laden,
    detailLaden,
    anlegen,
    statusWechseln,
    kennzahlenLaden,
    laboreLaden,
    zuruecksetzen,
  }
})
