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
  const detailNummer = ref<string | null>(null)
  const kennzahlen = ref<Kennzahlen | null>(null)
  const labore = ref<Labor[]>([])

  const filter = reactive<AuftragFilter>(leererFilter())

  const laedt = ref(false)
  const fehler = ref('')
  const feldFehler = ref<Record<string, string>>({})

  // Das Anlegen-Formular hat eigene Zustände, damit seine Fehler nicht im
  // Fehlerbanner der Queue erscheinen und der Submit nicht die Liste sperrt.
  const anlegenLaedt = ref(false)
  const anlegenFehler = ref('')
  const anlegenFeldFehler = ref<Record<string, string>>({})

  // Das Detail hat eigene Zustände, damit ein Fehler beim Statuswechsel nicht
  // im Fehlerbanner der Liste landet.
  const detailLaedt = ref(false)
  const detailFehler = ref('')
  const detailFeldFehler = ref<Record<string, string>>({})
  const wechselt = ref(false)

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

  /**
   * Lädt einen Auftrag mit Ereignisverlauf und öffnet das Detail.
   * `detailNummer` bleibt auch bei einem Fehler gesetzt, damit die Ansicht
   * einen erneuten Versuch anbieten kann.
   */
  async function detailLaden(auftragsnummer: string): Promise<void> {
    detailNummer.value = auftragsnummer
    // Beim Wechsel auf einen anderen Auftrag keine alten Kopfdaten stehen lassen.
    if (ausgewaehlt.value?.auftragsnummer !== auftragsnummer) ausgewaehlt.value = null
    detailLaedt.value = true
    detailFehler.value = ''
    detailFeldFehler.value = {}
    try {
      const auftrag = await api.ladeAuftrag(auftragsnummer)
      if (detailNummer.value === auftragsnummer) ausgewaehlt.value = auftrag
    } catch (e: unknown) {
      if (detailNummer.value !== auftragsnummer) return
      ausgewaehlt.value = null
      const anzeige = fehleranzeige(e)
      detailFehler.value = anzeige.meldung
      detailFeldFehler.value = anzeige.felder
    } finally {
      if (detailNummer.value === auftragsnummer) detailLaedt.value = false
    }
  }

  /** Schließt das Detail und verwirft seine Fehler. */
  function detailSchliessen(): void {
    detailNummer.value = null
    ausgewaehlt.value = null
    detailLaedt.value = false
    detailFehler.value = ''
    detailFeldFehler.value = {}
    wechselt.value = false
  }

  /** Verwirft Meldungen des Anlegen-Formulars, etwa beim Öffnen oder Schließen. */
  function anlegenZuruecksetzen(): void {
    anlegenFehler.value = ''
    anlegenFeldFehler.value = {}
  }

  /**
   * Legt einen Auftrag an. Liefert den neuen Auftrag oder `null` bei Fehlern.
   * Fehler landen in den Anlegen-Zuständen, nicht im Fehlerbanner der Queue.
   */
  async function anlegen(daten: NeuerAuftrag): Promise<AuftragDetail | null> {
    anlegenLaedt.value = true
    anlegenFehler.value = ''
    anlegenFeldFehler.value = {}
    try {
      const auftrag = await api.legeAuftragAn(daten)
      // Liste und Kennzahlen zeigen den neuen Auftrag, ohne das Detail zu öffnen.
      await Promise.all([laden(), kennzahlenLaden()])
      return auftrag
    } catch (e: unknown) {
      const anzeige = fehleranzeige(e)
      anlegenFehler.value = anzeige.meldung
      anlegenFeldFehler.value = anzeige.felder
      return null
    } finally {
      anlegenLaedt.value = false
    }
  }

  /**
   * Wechselt den Status über die API. Die Gültigkeit des Übergangs prüft das
   * Backend; hier wird nur die Antwort übernommen. Liefert `true` bei Erfolg.
   */
  async function statusWechseln(
    auftragsnummer: string,
    status: Status,
    kommentar = '',
  ): Promise<boolean> {
    wechselt.value = true
    detailFehler.value = ''
    detailFeldFehler.value = {}
    try {
      const aktualisiert = await api.wechsleStatus(auftragsnummer, status, kommentar)
      if (detailNummer.value === auftragsnummer) ausgewaehlt.value = aktualisiert
      // Liste und Detail zeigen nach dem Wechsel denselben Stand.
      await Promise.all([laden(), kennzahlenLaden()])
      return true
    } catch (e: unknown) {
      if (detailNummer.value === auftragsnummer) {
        const anzeige = fehleranzeige(e)
        detailFehler.value = anzeige.meldung
        detailFeldFehler.value = anzeige.felder
      }
      return false
    } finally {
      wechselt.value = false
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
    detailNummer.value = null
    kennzahlen.value = null
    labore.value = []
    Object.assign(filter, leererFilter())
    laedt.value = false
    fehler.value = ''
    feldFehler.value = {}
    anlegenLaedt.value = false
    anlegenFehler.value = ''
    anlegenFeldFehler.value = {}
    detailLaedt.value = false
    detailFehler.value = ''
    detailFeldFehler.value = {}
    wechselt.value = false
  }

  return {
    auftraege,
    gesamt,
    naechsteSeite,
    vorherigeSeite,
    ausgewaehlt,
    detailNummer,
    kennzahlen,
    labore,
    filter,
    laedt,
    fehler,
    feldFehler,
    anlegenLaedt,
    anlegenFehler,
    anlegenFeldFehler,
    detailLaedt,
    detailFehler,
    detailFeldFehler,
    wechselt,
    hatAuftraege,
    istLeer,
    laden,
    detailLaden,
    detailSchliessen,
    anlegen,
    anlegenZuruecksetzen,
    statusWechseln,
    kennzahlenLaden,
    laboreLaden,
    zuruecksetzen,
  }
})
