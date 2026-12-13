import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuftraegeStore } from './auftraege'
import { ApiFehler } from '@/api/client'
import type { Auftrag, AuftragDetail, Kennzahlen, Paginiert } from '@/types/auftraege'
import type { Labor } from '@/types/labor'
import * as auftraegeApi from '@/api/auftraege'
import * as kennzahlenApi from '@/api/kennzahlen'
import * as laboreApi from '@/api/labore'

vi.mock('@/api/auftraege', () => ({
  ladeAuftraege: vi.fn(),
  ladeAuftrag: vi.fn(),
  legeAuftragAn: vi.fn(),
  wechsleStatus: vi.fn(),
}))

vi.mock('@/api/kennzahlen', () => ({
  ladeKennzahlen: vi.fn(),
}))

vi.mock('@/api/labore', () => ({
  ladeLabore: vi.fn(),
}))

function macheAuftrag(teil: Partial<Auftrag> = {}): Auftrag {
  return {
    id: 1,
    auftragsnummer: 'AU-2026-0001',
    labor: { id: 1, name: 'Labor Nordlicht', kundennummer: 'L-1001' },
    indikation: 'krone',
    indikation_anzeige: 'Krone',
    material: 'zirkon_ml',
    material_anzeige: 'Zirkon ML',
    verfahren: 'fraesen',
    verfahren_anzeige: 'Fräsen',
    stl_mundsituation: '',
    stl_konstruktion: '',
    zahnhilfe: 'Krone 16',
    angulation_grad: null,
    prioritaet: 'normal',
    prioritaet_anzeige: 'Normal',
    wunschtermin: '2026-12-20',
    status: 'eingegangen',
    status_anzeige: 'Eingegangen',
    kommentar: '',
    erstellt_am: '2026-12-10T09:00:00Z',
    geaendert_am: '2026-12-10T09:00:00Z',
    abgeschlossen_am: null,
    ...teil,
  }
}

function macheDetail(teil: Partial<AuftragDetail> = {}): AuftragDetail {
  return { ...macheAuftrag(), ereignisse: [], ...teil }
}

function seite<T>(eintraege: T[] = []): Paginiert<T> {
  return {
    count: eintraege.length,
    next: null,
    previous: null,
    results: eintraege,
  }
}

function macheKennzahlen(): Kennzahlen {
  return {
    offen_je_status: { eingegangen: 1 },
    offen_gesamt: 1,
    express_offen: 0,
    express_anteil: 0,
    ueberfaellig: 0,
    durchlaufzeit_tage: null,
  }
}

describe('Auftrags-Store', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(seite())
    vi.mocked(kennzahlenApi.ladeKennzahlen).mockResolvedValue(macheKennzahlen())
    vi.mocked(laboreApi.ladeLabore).mockResolvedValue(seite<Labor>())
    setActivePinia(createPinia())
  })

  it('lädt die Liste und übernimmt Anzahl und Seitenverweise', async () => {
    const auftraege = [macheAuftrag(), macheAuftrag({ id: 2, auftragsnummer: 'AU-2026-0002' })]
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue({
      count: 42,
      next: 'http://localhost:8000/api/auftraege/?page=2',
      previous: null,
      results: auftraege,
    })
    const store = useAuftraegeStore()

    await store.laden()

    expect(store.auftraege).toEqual(auftraege)
    expect(store.gesamt).toBe(42)
    expect(store.naechsteSeite).toBe('http://localhost:8000/api/auftraege/?page=2')
    expect(store.vorherigeSeite).toBeNull()
    expect(store.hatAuftraege).toBe(true)
    expect(store.istLeer).toBe(false)
    expect(store.laedt).toBe(false)
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(1)
  })

  it('setzt bei einem Ladefehler die Meldung und leert die Liste', async () => {
    vi.mocked(auftraegeApi.ladeAuftraege).mockRejectedValue(new ApiFehler(500, 'Serverfehler'))
    const store = useAuftraegeStore()

    await store.laden()

    expect(store.fehler).toBe('Serverfehler')
    expect(store.auftraege).toEqual([])
    expect(store.gesamt).toBe(0)
    expect(store.naechsteSeite).toBeNull()
    expect(store.istLeer).toBe(false)
    expect(store.laedt).toBe(false)
  })

  it('lädt ein Detail und öffnet es', async () => {
    const detail = macheDetail({ status: 'geprueft', status_anzeige: 'Geprüft' })
    vi.mocked(auftraegeApi.ladeAuftrag).mockResolvedValue(detail)
    const store = useAuftraegeStore()

    await store.detailLaden('AU-2026-0001')

    expect(vi.mocked(auftraegeApi.ladeAuftrag)).toHaveBeenCalledWith('AU-2026-0001')
    expect(store.detailNummer).toBe('AU-2026-0001')
    expect(store.ausgewaehlt).toEqual(detail)
    expect(store.detailLaedt).toBe(false)
    expect(store.detailFehler).toBe('')
  })

  it('meldet einen Fehler beim Detail ohne den Verweis zu verlieren', async () => {
    vi.mocked(auftraegeApi.ladeAuftrag).mockRejectedValue(new ApiFehler(404, 'Nicht gefunden.'))
    const store = useAuftraegeStore()

    await store.detailLaden('AU-2026-9999')

    expect(store.detailNummer).toBe('AU-2026-9999')
    expect(store.ausgewaehlt).toBeNull()
    expect(store.detailFehler).toBe('Nicht gefunden.')
    expect(store.detailLaedt).toBe(false)
  })

  it('übernimmt beim Statuswechsel das Detail und lädt Liste und Kennzahlen neu', async () => {
    const store = useAuftraegeStore()
    vi.mocked(auftraegeApi.ladeAuftrag).mockResolvedValue(macheDetail())
    await store.detailLaden('AU-2026-0001')

    const aktualisiert = macheDetail({ status: 'in_fertigung', status_anzeige: 'In Fertigung' })
    vi.mocked(auftraegeApi.wechsleStatus).mockResolvedValue(aktualisiert)
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(seite([aktualisiert]))
    vi.mocked(auftraegeApi.ladeAuftraege).mockClear()
    vi.mocked(kennzahlenApi.ladeKennzahlen).mockClear()

    const erfolg = await store.statusWechseln('AU-2026-0001', 'in_fertigung', 'Freigegeben')

    expect(erfolg).toBe(true)
    expect(vi.mocked(auftraegeApi.wechsleStatus)).toHaveBeenCalledWith(
      'AU-2026-0001',
      'in_fertigung',
      'Freigegeben',
    )
    expect(store.ausgewaehlt?.status).toBe('in_fertigung')
    expect(store.ausgewaehlt?.status_anzeige).toBe('In Fertigung')
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(kennzahlenApi.ladeKennzahlen)).toHaveBeenCalledTimes(1)
    expect(store.auftraege).toEqual([aktualisiert])
    expect(store.wechselt).toBe(false)
    expect(store.detailFehler).toBe('')
  })

  it('meldet einen verbotenen Statuswechsel am Detail, ohne die Liste zu leeren', async () => {
    const store = useAuftraegeStore()
    vi.mocked(auftraegeApi.ladeAuftrag).mockResolvedValue(macheDetail())
    await store.detailLaden('AU-2026-0001')

    vi.mocked(auftraegeApi.wechsleStatus).mockRejectedValue(
      new ApiFehler(400, 'Dieser Statuswechsel ist nicht erlaubt.'),
    )

    const erfolg = await store.statusWechseln('AU-2026-0001', 'abgeschlossen')

    expect(erfolg).toBe(false)
    expect(store.detailFehler).toBe('Dieser Statuswechsel ist nicht erlaubt.')
    expect(store.wechselt).toBe(false)
    expect(store.ausgewaehlt?.status).toBe('eingegangen')
  })

  it('gibt beim Anlegen den neuen Auftrag zurück und aktualisiert die Liste', async () => {
    const neuer = macheDetail({ id: 7, auftragsnummer: 'AU-2026-0007' })
    vi.mocked(auftraegeApi.legeAuftragAn).mockResolvedValue(neuer)
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(seite([neuer]))
    const store = useAuftraegeStore()

    const ergebnis = await store.anlegen({
      labor: 1,
      indikation: 'krone',
      material: 'zirkon_ml',
      verfahren: 'fraesen',
      stl_mundsituation: '',
      stl_konstruktion: '',
      zahnhilfe: 'Krone 16',
      prioritaet: 'normal',
      wunschtermin: '2026-12-20',
      kommentar: '',
    })

    expect(ergebnis).toEqual(neuer)
    expect(store.anlegenLaedt).toBe(false)
    expect(store.anlegenFehler).toBe('')
    expect(store.anlegenFeldFehler).toEqual({})
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(kennzahlenApi.ladeKennzahlen)).toHaveBeenCalledTimes(1)
    expect(store.auftraege).toEqual([neuer])
  })

  it('legt bei einem Fehler nichts an und zeigt die Feldfehler am Formular', async () => {
    vi.mocked(auftraegeApi.legeAuftragAn).mockRejectedValue(
      new ApiFehler(400, 'Bitte Eingaben prüfen.', {
        zahnhilfe: 'Bitte die Zahnhilfe angeben.',
      }),
    )
    const store = useAuftraegeStore()

    const ergebnis = await store.anlegen({
      labor: 1,
      indikation: 'krone',
      material: 'zirkon_ml',
      verfahren: 'fraesen',
      stl_mundsituation: '',
      stl_konstruktion: '',
      zahnhilfe: '',
      prioritaet: 'normal',
      wunschtermin: '2026-12-20',
      kommentar: '',
    })

    expect(ergebnis).toBeNull()
    expect(store.anlegenLaedt).toBe(false)
    expect(store.anlegenFehler).toBe('Bitte Eingaben prüfen.')
    expect(store.anlegenFeldFehler).toEqual({ zahnhilfe: 'Bitte die Zahnhilfe angeben.' })
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).not.toHaveBeenCalled()
  })
})
