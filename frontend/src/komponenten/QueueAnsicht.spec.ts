import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import QueueAnsicht from './QueueAnsicht.vue'
import { ApiFehler } from '@/api/client'
import type { Auftrag, Paginiert } from '@/types/auftraege'
import * as auftraegeApi from '@/api/auftraege'
import * as laboreApi from '@/api/labore'

vi.mock('@/api/auftraege', () => ({
  ladeAuftraege: vi.fn(),
  ladeAuftrag: vi.fn(),
  legeAuftragAn: vi.fn(),
  wechsleStatus: vi.fn(),
}))

vi.mock('@/api/labore', () => ({
  ladeLabore: vi.fn(),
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
    kommentar: '',
    erstellt_am: '2026-12-10T09:00:00Z',
    geaendert_am: '2026-12-10T09:00:00Z',
    abgeschlossen_am: null,
    ...teil,
  }
}

function seite(auftraege: Auftrag[] = []): Paginiert<Auftrag> {
  return {
    count: auftraege.length,
    next: null,
    previous: null,
    results: auftraege,
  }
}

function knopfMitText(wrapper: { findAll(selector: string): DOMWrapper<Element>[] }, text: string): DOMWrapper<Element> {
  const knopf = wrapper.findAll('button').find((kandidat) => kandidat.text() === text)
  if (!knopf) throw new Error(`Knopf „${text}“ fehlt`)
  return knopf
}

describe('QueueAnsicht', () => {
  let pinia: Pinia

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(seite())
    vi.mocked(laboreApi.ladeLabore).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function montieren() {
    return mount(QueueAnsicht, { global: { plugins: [pinia] } })
  }

  it('zeigt während des Ladens einen Status-Hinweis', async () => {
    vi.mocked(auftraegeApi.ladeAuftraege).mockReturnValue(
      new Promise<Paginiert<Auftrag>>(() => {}),
    )

    const wrapper = montieren()
    await flushPromises()

    const hinweis = wrapper.get('[role="status"]')
    expect(hinweis.text()).toContain('Aufträge werden geladen')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('zeigt bei leerer Liste einen Hinweis und setzt die Filter zurück', async () => {
    const wrapper = montieren()
    await flushPromises()

    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(1)

    await knopfMitText(wrapper, 'Filter zurücksetzen').trigger('click')
    await flushPromises()

    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(2)
  })

  it('zeigt einen Fehler mit der Meldung der API und lädt auf Wunsch erneut', async () => {
    vi.mocked(auftraegeApi.ladeAuftraege).mockRejectedValue(
      new ApiFehler(0, 'Der Server ist nicht erreichbar. Läuft das Backend?'),
    )

    const wrapper = montieren()
    await flushPromises()

    const banner = wrapper.get('[role="alert"]')
    expect(banner.text()).toContain('Der Server ist nicht erreichbar.')

    await knopfMitText(wrapper, 'Erneut versuchen').trigger('click')
    await flushPromises()

    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(2)
  })

  it('zeigt die Zeilen mit den Anzeigetexten der API', async () => {
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(
      seite([
        macheAuftrag(),
        macheAuftrag({
          id: 2,
          auftragsnummer: 'A-2026-0002',
          status: 'in_fertigung',
          status_anzeige: 'In Fertigung',
          prioritaet: 'express',
          prioritaet_anzeige: 'Express',
        }),
      ]),
    )

    const wrapper = montieren()
    await flushPromises()

    const tabelle = wrapper.get('table')
    expect(tabelle.text()).toContain('A-2026-0001')
    expect(tabelle.text()).toContain('Labor Nordlicht')
    expect(tabelle.text()).toContain('In Fertigung')
    expect(tabelle.text()).toContain('Express')
    expect(wrapper.text()).toContain('2 von 2 Aufträgen')
  })

  it('sortiert beim Klick auf einen Spaltenkopf und kehrt die Richtung um', async () => {
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(seite([macheAuftrag()]))

    const wrapper = montieren()
    await flushPromises()

    const kopf = wrapper.findAll('th').find((th) => th.text().includes('Wunschtermin'))
    if (!kopf) throw new Error('Spalte „Wunschtermin“ fehlt')
    expect(kopf.attributes('aria-sort')).toBe('ascending')

    await kopf.get('button').trigger('click')
    await flushPromises()

    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenLastCalledWith(
      expect.objectContaining({ ordering: '-wunschtermin' }),
    )
    expect(kopf.attributes('aria-sort')).toBe('descending')
  })

  it('lädt bei geändertem Filter neu', async () => {
    const wrapper = montieren()
    await flushPromises()

    await wrapper.get('#filter-ueberfaellig').setValue(true)
    await flushPromises()

    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenLastCalledWith(
      expect.objectContaining({ ueberfaellig: true, page: 1 }),
    )
  })

  it('sucht erst nach der Verzögerung', async () => {
    const wrapper = montieren()
    await flushPromises()

    await wrapper.get('#filter-suche').setValue('krone')
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(1)

    await new Promise((loese) => setTimeout(loese, 350))
    await flushPromises()

    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenCalledTimes(2)
    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenLastCalledWith(
      expect.objectContaining({ suche: 'krone' }),
    )
  })

  it('öffnet das Detail über die Öffnen-Aktion der Zeile', async () => {
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue(seite([macheAuftrag()]))
    vi.mocked(auftraegeApi.ladeAuftrag).mockResolvedValue({
      ...macheAuftrag(),
      ereignisse: [],
    })

    const wrapper = montieren()
    await flushPromises()

    await knopfMitText(wrapper, 'Öffnen').trigger('click')
    await flushPromises()

    expect(vi.mocked(auftraegeApi.ladeAuftrag)).toHaveBeenCalledWith('A-2026-0001')
  })

  it('blättert über die Seitenlinks des Stores', async () => {    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue({
      count: 42,
      next: 'http://localhost:8000/api/auftraege/?page=2',
      previous: null,
      results: [macheAuftrag()],
    })

    const wrapper = montieren()
    await flushPromises()

    const zurueck = knopfMitText(wrapper, 'Zurück')
    const weiter = knopfMitText(wrapper, 'Weiter')
    expect(zurueck.attributes('disabled')).toBeDefined()
    expect(weiter.attributes('disabled')).toBeUndefined()

    await weiter.trigger('click')
    await flushPromises()

    expect(vi.mocked(auftraegeApi.ladeAuftraege)).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    )
  })
})
