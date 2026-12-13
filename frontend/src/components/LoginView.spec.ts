import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import LoginView from './LoginView.vue'
import { ApiError } from '@/api/client'
import { DEMO_CREDENTIALS } from '@/config'
import { useSessionStore } from '@/stores/session'
import * as authApi from '@/api/auth'

vi.mock('@/api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}))

interface ButtonList {
  findAll(selector: string): DOMWrapper<Element>[]
}

function buttonWithText(wrapper: ButtonList, text: string): DOMWrapper<Element> {
  const button = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!button) throw new Error(`Button "${text}" is missing`)
  return button
}

describe('LoginView', () => {
  let pinia: Pinia

  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountView() {
    return mount(LoginView, { global: { plugins: [pinia] } })
  }

  it('fills both fields for the demo account and logs in exactly once', async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      token: 'test-token',
      user: { id: 1, username: DEMO_CREDENTIALS.username },
    })

    const wrapper = mountView()
    await buttonWithText(wrapper, 'Demo-Zugang verwenden').trigger('click')

    expect(wrapper.get<HTMLInputElement>('#login-username').element.value).toBe(
      DEMO_CREDENTIALS.username,
    )
    expect(wrapper.get<HTMLInputElement>('#login-password').element.value).toBe(
      DEMO_CREDENTIALS.password,
    )
    expect(vi.mocked(authApi.login)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(authApi.login)).toHaveBeenCalledWith({
      username: DEMO_CREDENTIALS.username,
      password: DEMO_CREDENTIALS.password,
    })

    await flushPromises()
    expect(useSessionStore().isAuthenticated).toBe(true)
  })

  it('shows API field errors at the affected field', async () => {
    vi.mocked(authApi.register).mockRejectedValue(
      new ApiError(400, 'Bitte Eingaben prüfen.', {
        username: 'Dieser Benutzername ist bereits vergeben.',
      }),
    )

    const wrapper = mountView()
    await buttonWithText(wrapper, 'Registrieren').trigger('click')
    await wrapper.get('#login-username').setValue('demo')
    await wrapper.get('#login-password').setValue('geheim1234')
    await wrapper.get('#login-password-confirmation').setValue('geheim1234')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const field = wrapper.get('#login-username')
    expect(field.attributes('aria-invalid')).toBe('true')
    expect(field.attributes('aria-describedby')).toBe('login-username-error')
    expect(wrapper.get('#login-username-error').text()).toBe(
      'Dieser Benutzername ist bereits vergeben.',
    )
  })

  it('checks the password confirmation locally without asking the API', async () => {
    const wrapper = mountView()
    await buttonWithText(wrapper, 'Registrieren').trigger('click')
    await wrapper.get('#login-username').setValue('neu')
    await wrapper.get('#login-password').setValue('geheim1234')
    await wrapper.get('#login-password-confirmation').setValue('anders')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.text()).toContain('Die Passwörter stimmen nicht überein.')
    expect(vi.mocked(authApi.register)).not.toHaveBeenCalled()
  })
})
