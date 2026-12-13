import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import App from './App.vue'
import { useSitzungStore } from './stores/sitzung'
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
