import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import App from './App.vue'
import { useSitzungStore } from './stores/sitzung'
import * as authApi from './api/auth'

vi.mock('@/api/auth', () => ({
  anmelden: vi.fn(),
  registrieren: vi.fn(),
  abmelden: vi.fn(),
  ladeIch: vi.fn(),
}))

describe('App', () => {
  let pinia: Pinia

  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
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

  it('zeigt mit Sitzung den angemeldeten Zustand statt des Formulars', () => {
    const sitzung = useSitzungStore()
    sitzung.token = 'test-token'
    sitzung.benutzer = { id: 1, benutzername: 'demo' }

    const wrapper = montieren()

    expect(wrapper.text()).toContain('Angemeldet als')
    expect(wrapper.text()).toContain('demo')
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
