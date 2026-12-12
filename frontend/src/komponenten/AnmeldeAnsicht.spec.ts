import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import AnmeldeAnsicht from './AnmeldeAnsicht.vue'
import { ApiFehler } from '@/api/client'
import { DEMO_ZUGANG } from '@/config'
import { useSitzungStore } from '@/stores/sitzung'
import * as authApi from '@/api/auth'

vi.mock('@/api/auth', () => ({
  anmelden: vi.fn(),
  registrieren: vi.fn(),
  abmelden: vi.fn(),
  ladeIch: vi.fn(),
}))

interface KnopfListe {
  findAll(selector: string): DOMWrapper<Element>[]
}

function knopfMitText(wrapper: KnopfListe, text: string): DOMWrapper<Element> {
  const knopf = wrapper.findAll('button').find((kandidat) => kandidat.text() === text)
  if (!knopf) throw new Error(`Knopf „${text}“ fehlt`)
  return knopf
}

describe('AnmeldeAnsicht', () => {
  let pinia: Pinia

  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function montieren() {
    return mount(AnmeldeAnsicht, { global: { plugins: [pinia] } })
  }

  it('trägt beim Demo-Zugang beide Felder ein und meldet genau einmal an', async () => {
    vi.mocked(authApi.anmelden).mockResolvedValue({
      token: 'test-token',
      benutzer: { id: 1, benutzername: DEMO_ZUGANG.benutzername },
    })

    const wrapper = montieren()
    await knopfMitText(wrapper, 'Demo-Zugang verwenden').trigger('click')

    expect(wrapper.get<HTMLInputElement>('#anmelde-benutzername').element.value).toBe(
      DEMO_ZUGANG.benutzername,
    )
    expect(wrapper.get<HTMLInputElement>('#anmelde-passwort').element.value).toBe(
      DEMO_ZUGANG.passwort,
    )
    expect(vi.mocked(authApi.anmelden)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(authApi.anmelden)).toHaveBeenCalledWith({
      benutzername: DEMO_ZUGANG.benutzername,
      passwort: DEMO_ZUGANG.passwort,
    })

    await flushPromises()
    expect(useSitzungStore().istAngemeldet).toBe(true)
  })

  it('zeigt Feldfehler der API am betroffenen Feld', async () => {
    vi.mocked(authApi.registrieren).mockRejectedValue(
      new ApiFehler(400, 'Bitte Eingaben prüfen.', {
        benutzername: 'Dieser Benutzername ist bereits vergeben.',
      }),
    )

    const wrapper = montieren()
    await knopfMitText(wrapper, 'Registrieren').trigger('click')
    await wrapper.get('#anmelde-benutzername').setValue('demo')
    await wrapper.get('#anmelde-passwort').setValue('geheim1234')
    await wrapper.get('#anmelde-passwort-wiederholung').setValue('geheim1234')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const feld = wrapper.get('#anmelde-benutzername')
    expect(feld.attributes('aria-invalid')).toBe('true')
    expect(feld.attributes('aria-describedby')).toBe('anmelde-benutzername-fehler')
    expect(wrapper.get('#anmelde-benutzername-fehler').text()).toBe(
      'Dieser Benutzername ist bereits vergeben.',
    )
  })

  it('prüft die Passwortwiederholung lokal, ohne die API zu fragen', async () => {
    const wrapper = montieren()
    await knopfMitText(wrapper, 'Registrieren').trigger('click')
    await wrapper.get('#anmelde-benutzername').setValue('neu')
    await wrapper.get('#anmelde-passwort').setValue('geheim1234')
    await wrapper.get('#anmelde-passwort-wiederholung').setValue('anders')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.text()).toContain('Die Passwörter stimmen nicht überein.')
    expect(vi.mocked(authApi.registrieren)).not.toHaveBeenCalled()
  })
})
