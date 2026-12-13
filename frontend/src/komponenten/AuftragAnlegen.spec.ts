import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import AuftragAnlegen from './AuftragAnlegen.vue'
import { ApiFehler } from '@/api/client'
import type { Auftrag, AuftragDetail, Kennzahlen, Paginiert } from '@/types/auftraege'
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
    stl_konstruktion: 'konstruktion.stl',
    zahnhilfe: 'Krone 16',
    angulation_grad: null,
    prioritaet: 'normal',
    prioritaet_anzeige: 'Normal',
    wunschtermin: '2026-12-20',
    status: 'eingegangen',
    status_anzeige: 'Eingegangen',
    kommentar: '',
    erstellt_am: '2026-12-10T09:00:00',
    geaendert_am: '2026-12-10T09:00:00',
    abgeschlossen_am: null,
    ...teil,
  }
}

function macheDetail(teil: Partial<AuftragDetail> = {}): AuftragDetail {
  return { ...macheAuftrag(), ereignisse: [], ...teil }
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

describe('AuftragAnlegen', () => {
  let pinia: Pinia

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(leereSeite())
    vi.mocked(auftraegeApi.legeAuftragAn).mockResolvedValue(macheDetail())
    vi.mocked(kennzahlenApi.ladeKennzahlen).mockResolvedValue(macheKennzahlen())
    vi.mocked(laboreApi.ladeLabore).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 1,
          name: 'Labor Nordlicht',
          kundennummer: 'L-1001',
          ort: 'Kiel',
          ansprechpartner: '',
          aktiv: true,
        },
      ],
    })
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function montieren() {
    return mount(AuftragAnlegen, { global: { plugins: [pinia] } })
  }

  async function ausfuellen(wrapper: ReturnType<typeof montieren>): Promise<void> {
    await flushPromises()
    await wrapper.get('#anlegen-labor').setValue('1')
    await wrapper.get('#anlegen-indikation').setValue('krone')
    await wrapper.get('#anlegen-material').setValue('zirkon_ml')
    await wrapper.get('#anlegen-verfahren').setValue('fraesen')
    await wrapper.get('#anlegen-stl-konstruktion').setValue('konstruktion.stl')
    await wrapper.get('#anlegen-wunschtermin').setValue('2026-12-20')
  }

  it('meldet fehlende Pflichtfelder lokal, ohne die API zu fragen', async () => {
    const wrapper = montieren()
    await flushPromises()

    await wrapper.get('form').trigger('submit')

    expect(vi.mocked(auftraegeApi.legeAuftragAn)).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Bitte Labor wählen.')
    expect(wrapper.text()).toContain('Bitte STL der Konstruktion angeben.')
    expect(wrapper.text()).toContain('Bitte Wunschtermin angeben.')

    const labor = wrapper.get('#anlegen-labor')
    expect(labor.attributes('aria-invalid')).toBe('true')
    expect(labor.attributes('aria-describedby')).toBe('anlegen-labor-fehler')
  })

  it('zeigt Feldfehler der API am betroffenen Feld', async () => {
    vi.mocked(auftraegeApi.legeAuftragAn).mockRejectedValue(
      new ApiFehler(400, 'Bitte Eingaben prüfen.', {
        verfahren: 'Zirkon ML wird nicht im Verfahren SLM gefertigt.',
      }),
    )

    const wrapper = montieren()
    await ausfuellen(wrapper)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const feld = wrapper.get('#anlegen-verfahren')
    expect(feld.attributes('aria-invalid')).toBe('true')
    expect(feld.attributes('aria-describedby')).toBe('anlegen-verfahren-fehler')
    expect(wrapper.get('#anlegen-verfahren-fehler').text()).toBe(
      'Zirkon ML wird nicht im Verfahren SLM gefertigt.',
    )
    expect(wrapper.get('[role="alert"]').text()).toContain('Bitte Eingaben prüfen.')
    // Das Formular bleibt gefüllt, damit man den Fehler korrigieren kann.
    expect(wrapper.get<HTMLInputElement>('#anlegen-stl-konstruktion').element.value).toBe(
      'konstruktion.stl',
    )
  })

  it('setzt nach erfolgreichem Anlegen zurück und zeigt die Auftragsnummer', async () => {
    const wrapper = montieren()
    await ausfuellen(wrapper)
    await wrapper.get('#anlegen-kommentar').setValue('Bitte eilig.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(vi.mocked(auftraegeApi.legeAuftragAn)).toHaveBeenCalledWith({
      labor: 1,
      indikation: 'krone',
      material: 'zirkon_ml',
      verfahren: 'fraesen',
      stl_mundsituation: '',
      stl_konstruktion: 'konstruktion.stl',
      zahnhilfe: '',
      angulation_grad: null,
      prioritaet: 'normal',
      wunschtermin: '2026-12-20',
      kommentar: 'Bitte eilig.',
    })

    const status = wrapper.get('[role="status"]')
    expect(status.text()).toBe('Auftrag AU-2026-0001 wurde angelegt.')
    expect(wrapper.get<HTMLInputElement>('#anlegen-labor').element.value).toBe('')
    expect(wrapper.get<HTMLInputElement>('#anlegen-stl-konstruktion').element.value).toBe('')
    // Die Queue wird nach dem Anlegen neu geladen.
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalled()
  })

  it('zeigt die Angulation erst nach gewählter Indikation', async () => {
    const wrapper = montieren()
    await flushPromises()

    expect(wrapper.find('#anlegen-angulation-grad').exists()).toBe(false)

    await wrapper.get('#anlegen-indikation').setValue('steg')
    expect(wrapper.find('#anlegen-angulation-grad').exists()).toBe(true)

    await wrapper.get('#anlegen-indikation').setValue('')
    expect(wrapper.find('#anlegen-angulation-grad').exists()).toBe(false)
  })

  it('meldet Abbrechen an die Elternansicht', async () => {
    const wrapper = montieren()
    await flushPromises()

    await knopfMitText(wrapper, 'Abbrechen').trigger('click')

    expect(wrapper.emitted('schliessen')).toHaveLength(1)
  })
})
