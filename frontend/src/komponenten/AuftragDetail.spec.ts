import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import AuftragDetail from './AuftragDetail.vue'
import { ApiFehler } from '@/api/client'
import { useAuftraegeStore } from '@/stores/auftraege'
import type {
  Auftrag,
  AuftragDetail as AuftragDetailTyp,
  Kennzahlen,
  Paginiert,
  StatusEreignis,
} from '@/types/auftraege'
import * as auftraegeApi from '@/api/auftraege'
import * as kennzahlenApi from '@/api/kennzahlen'

vi.mock('@/api/auftraege', () => ({
  ladeAuftraege: vi.fn(),
  ladeAuftrag: vi.fn(),
  legeAuftragAn: vi.fn(),
  wechsleStatus: vi.fn(),
}))

vi.mock('@/api/kennzahlen', () => ({
  ladeKennzahlen: vi.fn(),
}))

function macheAuftrag(teil: Partial<Auftrag> = {}): Auftrag {
  return {
    id: 1,
    auftragsnummer: 'A-2026-0001',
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
    kommentar: 'Bitte bis Freitag.',
    erstellt_am: '2026-12-10T09:00:00',
    geaendert_am: '2026-12-10T09:00:00',
    abgeschlossen_am: null,
    ...teil,
  }
}

function macheEreignisse(): StatusEreignis[] {
  return [
    {
      id: 1,
      von_status: '',
      von_status_anzeige: '',
      nach_status: 'eingegangen',
      nach_status_anzeige: 'Eingegangen',
      kommentar: 'Auftrag angelegt',
      erstellt_am: '2026-12-10T09:00:00',
    },
    {
      id: 2,
      von_status: 'eingegangen',
      von_status_anzeige: 'Eingegangen',
      nach_status: 'geprueft',
      nach_status_anzeige: 'Geprüft',
      kommentar: '',
      erstellt_am: '2026-12-11T10:30:00',
    },
  ]
}

function macheDetail(teil: Partial<AuftragDetailTyp> = {}): AuftragDetailTyp {
  return { ...macheAuftrag(), ereignisse: macheEreignisse(), ...teil }
}

function leereSeite(): Paginiert<Auftrag> {
  return { count: 0, next: null, previous: null, results: [] }
}

function macheKennzahlen(): Kennzahlen {
  return {
    offen_je_status: {},
    offen_gesamt: 0,
    express_offen: 0,
    express_anteil: 0,
    ueberfaellig: 0,
    durchlaufzeit_tage: null,
  }
}

function knopfMitText(
  wrapper: { findAll(selector: string): DOMWrapper<Element>[] },
  text: string,
): DOMWrapper<Element> {
  const knopf = wrapper.findAll('button').find((kandidat) => kandidat.text() === text)
  if (!knopf) throw new Error(`Knopf „${text}“ fehlt`)
  return knopf
}

describe('AuftragDetail', () => {
  let pinia: Pinia

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(leereSeite())
    vi.mocked(auftraegeApi.ladeAuftrag).mockResolvedValue(macheDetail())
    vi.mocked(auftraegeApi.wechsleStatus).mockResolvedValue(macheDetail())
    vi.mocked(kennzahlenApi.ladeKennzahlen).mockResolvedValue(macheKennzahlen())
    pinia = createPinia()
    setActivePinia(pinia)
  })

  async function oeffnen(detail: AuftragDetailTyp = macheDetail()) {
    vi.mocked(auftraegeApi.ladeAuftrag).mockResolvedValue(detail)
    const store = useAuftraegeStore()
    await store.detailLaden(detail.auftragsnummer)
    return store
  }

  function montieren() {
    return mount(AuftragDetail, { global: { plugins: [pinia] } })
  }

  it('zeigt die Kopfdaten aus der Detail-Antwort', async () => {
    await oeffnen()
    const wrapper = montieren()

    const text = wrapper.text()
    expect(text).toContain('Auftrag A-2026-0001')
    expect(text).toContain('Labor Nordlicht')
    expect(text).toContain('L-1001')
    expect(text).toContain('Krone')
    expect(text).toContain('Zirkon ML')
    expect(text).toContain('Fräsen')
    expect(text).toContain('Krone 16')
    expect(text).toContain('20.12.2026')
    expect(text).toContain('Bitte bis Freitag.')
    expect(text).toContain('09:00')
    expect(text).toContain('Eingegangen → Geprüft')
    expect(text).toContain('Auftrag angelegt')
  })

  it('stellt einen leeren Ereignisverlauf sauber dar', async () => {
    await oeffnen(macheDetail({ ereignisse: [] }))
    const wrapper = montieren()

    expect(wrapper.text()).toContain('Noch keine Ereignisse.')
  })

  it('sendet Zielstatus und Kommentar an den Store und meldet den Erfolg', async () => {
    await oeffnen()
    const wrapper = montieren()

    await wrapper.get('#detail-zielstatus').setValue('geprueft')
    await wrapper.get('#detail-kommentar').setValue('Freigegeben')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(vi.mocked(auftraegeApi.wechsleStatus)).toHaveBeenCalledWith(
      'A-2026-0001',
      'geprueft',
      'Freigegeben',
    )
    expect(wrapper.text()).toContain('Status gewechselt.')
    // Die Liste wird nach dem Wechsel neu geladen.
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalled()
  })

  it('bietet alle Status außer dem aktuellen an', async () => {
    await oeffnen()
    const wrapper = montieren()

    const werte = wrapper
      .findAll('#detail-zielstatus option')
      .map((option) => option.attributes('value'))
    expect(werte).toContain('geprueft')
    expect(werte).toContain('storniert')
    expect(werte).not.toContain('eingegangen')
  })

  it('zeigt Feldfehler der API am betroffenen Feld', async () => {
    vi.mocked(auftraegeApi.wechsleStatus).mockRejectedValue(
      new ApiFehler(400, 'Bitte Eingaben prüfen.', {
        kommentar: 'Für eine Stornierung ist ein Kommentar erforderlich.',
      }),
    )
    await oeffnen()
    const wrapper = montieren()

    await wrapper.get('#detail-zielstatus').setValue('storniert')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const feld = wrapper.get('#detail-kommentar')
    expect(feld.attributes('aria-invalid')).toBe('true')
    expect(feld.attributes('aria-describedby')).toBe('detail-kommentar-fehler')
    expect(wrapper.get('#detail-kommentar-fehler').text()).toBe(
      'Für eine Stornierung ist ein Kommentar erforderlich.',
    )
  })

  it('zeigt Ladefehler und lädt auf Wunsch erneut', async () => {
    vi.mocked(auftraegeApi.ladeAuftrag).mockRejectedValueOnce(
      new ApiFehler(0, 'Der Server ist nicht erreichbar. Läuft das Backend?'),
    )
    const store = useAuftraegeStore()
    await store.detailLaden('A-2026-0001')

    const wrapper = montieren()
    expect(wrapper.get('[role="alert"]').text()).toContain('Der Server ist nicht erreichbar.')

    vi.mocked(auftraegeApi.ladeAuftrag).mockResolvedValue(macheDetail())
    await knopfMitText(wrapper, 'Erneut versuchen').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Kopfdaten')
    expect(vi.mocked(auftraegeApi.ladeAuftrag)).toHaveBeenCalledTimes(2)
  })

  it('schließt das Detail über den Schließen-Knopf', async () => {
    const store = await oeffnen()
    const wrapper = montieren()

    await knopfMitText(wrapper, 'Schließen').trigger('click')

    expect(store.detailNummer).toBeNull()
    expect(store.ausgewaehlt).toBeNull()
  })
})
