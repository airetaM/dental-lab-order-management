import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import App from './App.vue'
import { useSitzungStore } from './stores/sitzung'
import { useAuftraegeStore } from './stores/auftraege'
import type { AuftragDetail } from './types/auftraege'
import * as authApi from './api/auth'
import * as auftraegeApi from './api/auftraege'
import * as laboreApi from './api/labore'

vi.mock('@/api/auth', () => ({
  anmelden: vi.fn(),
  registrieren: vi.fn(),
  abmelden: vi.fn(),
  ladeIch: vi.fn(),
}))

vi.mock('@/api/auftraege', () => ({
  ladeAuftraege: vi.fn(),
  ladeAuftrag: vi.fn(),
  legeAuftragAn: vi.fn(),
  wechsleStatus: vi.fn(),
}))

vi.mock('@/api/labore', () => ({
  ladeLabore: vi.fn(),
}))

function macheDetail(): AuftragDetail {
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
    erstellt_am: '2026-12-10T09:00:00',
    geaendert_am: '2026-12-10T09:00:00',
    abgeschlossen_am: null,
    ereignisse: [],
  }
}

describe('App', () => {
  let pinia: Pinia

  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(auftraegeApi.ladeAuftraege).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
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
    return mount(App, { global: { plugins: [pinia] } })
  }

  it('zeigt ohne Sitzung die Anmelde-Ansicht', () => {
    const wrapper = montieren()

    expect(wrapper.text()).toContain('Labor-Queue')
    expect(wrapper.text()).toContain('Demo-Zugang verwenden')
    expect(wrapper.find('#anmelde-benutzername').exists()).toBe(true)
    expect(wrapper.get('.umschalter button').attributes('aria-pressed')).toBe('true')
  })

  it('zeigt mit Sitzung die Queue statt des Formulars', async () => {
    const sitzung = useSitzungStore()
    sitzung.token = 'test-token'
    sitzung.benutzer = { id: 1, benutzername: 'demo' }

    const wrapper = montieren()
    await flushPromises()

    expect(wrapper.text()).toContain('Angemeldet als')
    expect(wrapper.text()).toContain('demo')
    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')
    expect(wrapper.find('#anmelde-benutzername').exists()).toBe(false)
  })

  it('zeigt das Detail-Panel neben der Queue und schließt es wieder', async () => {
    const sitzung = useSitzungStore()
    sitzung.token = 'test-token'
    sitzung.benutzer = { id: 1, benutzername: 'demo' }

    const auftraege = useAuftraegeStore()
    auftraege.detailNummer = 'A-2026-0001'
    auftraege.ausgewaehlt = macheDetail()

    const wrapper = montieren()
    await flushPromises()

    expect(wrapper.text()).toContain('Auftrag A-2026-0001')
    expect(wrapper.text()).toContain('Kopfdaten')
    // Die Queue bleibt mit ihren Filtern sichtbar.
    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')

    const schliessen = wrapper.findAll('button').find((knopf) => knopf.text() === 'Schließen')
    if (!schliessen) throw new Error('Schließen-Knopf fehlt')
    await schliessen.trigger('click')

    expect(auftraege.detailNummer).toBeNull()
    expect(wrapper.text()).not.toContain('Kopfdaten')
    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')
  })

  it('öffnet das Anlegen-Formular aus dem Kopfbereich und schließt es wieder', async () => {
    const sitzung = useSitzungStore()
    sitzung.token = 'test-token'
    sitzung.benutzer = { id: 1, benutzername: 'demo' }

    const wrapper = montieren()
    await flushPromises()

    const knopf = wrapper.get('button[aria-controls="anlegen-panel"]')
    expect(knopf.text()).toBe('Auftrag anlegen')
    expect(knopf.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('#anlegen-panel').exists()).toBe(false)

    await knopf.trigger('click')
    await flushPromises()

    expect(wrapper.find('#anlegen-panel').exists()).toBe(true)
    expect(wrapper.get('button[aria-controls="anlegen-panel"]').attributes('aria-expanded')).toBe(
      'true',
    )

    const abbrechen = wrapper.findAll('button').find((kandidat) => kandidat.text() === 'Abbrechen')
    if (!abbrechen) throw new Error('Abbrechen-Knopf fehlt')
    await abbrechen.trigger('click')

    expect(wrapper.find('#anlegen-panel').exists()).toBe(false)
  })

  it('zeigt nie Formular und Detail gleichzeitig', async () => {
    const sitzung = useSitzungStore()
    sitzung.token = 'test-token'
    sitzung.benutzer = { id: 1, benutzername: 'demo' }

    const auftraege = useAuftraegeStore()
    auftraege.detailNummer = 'A-2026-0001'
    auftraege.ausgewaehlt = macheDetail()

    const wrapper = montieren()
    await flushPromises()

    expect(wrapper.text()).toContain('Kopfdaten')

    await wrapper.get('button[aria-controls="anlegen-panel"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('#anlegen-panel').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Kopfdaten')

    // Öffnet die Queue ein Detail, weicht das Formular.
    auftraege.detailNummer = 'A-2026-0001'
    auftraege.ausgewaehlt = macheDetail()
    await flushPromises()

    expect(wrapper.find('#anlegen-panel').exists()).toBe(false)
    expect(wrapper.text()).toContain('Kopfdaten')
  })

  it('meldet ab und zeigt wieder die Anmelde-Ansicht', async () => {
    vi.mocked(authApi.abmelden).mockResolvedValue(undefined)
    const sitzung = useSitzungStore()
    sitzung.token = 'test-token'
    sitzung.benutzer = { id: 1, benutzername: 'demo' }

    const wrapper = montieren()
    const abmelden = wrapper.findAll('button').find((knopf) => knopf.text() === 'Abmelden')
    if (!abmelden) throw new Error('Abmelden-Knopf fehlt')

    await abmelden.trigger('click')
    await flushPromises()

    expect(sitzung.istAngemeldet).toBe(false)
    expect(wrapper.text()).toContain('Demo-Zugang verwenden')
  })
})
