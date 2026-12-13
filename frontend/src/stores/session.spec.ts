import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from './session'
import { ApiError, TOKEN_KEY } from '@/api/client'
import * as authApi from '@/api/auth'

vi.mock('@/api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}))

const USER = { id: 1, username: 'demo' }

describe('session store', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('sets token and user on login and stores the token', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ token: 'abc123', user: USER })
    const store = useSessionStore()

    const ok = await store.login({ username: 'demo', password: 'demo1234' })

    expect(ok).toBe(true)
    expect(store.token).toBe('abc123')
    expect(store.user).toEqual(USER)
    expect(store.isAuthenticated).toBe(true)
    expect(store.loading).toBe(false)
    expect(localStorage.getItem(TOKEN_KEY)).toBe('abc123')
  })

  it('reports a wrong password and sets no token', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError(401, 'Benutzername oder Passwort ist falsch.'),
    )
    const store = useSessionStore()

    const ok = await store.login({ username: 'demo', password: 'falsch' })

    expect(ok).toBe(false)
    expect(store.token).toBeNull()
    expect(store.user).toBeNull()
    expect(store.isAuthenticated).toBe(false)
    expect(store.error).toBe('Benutzername oder Passwort ist falsch.')
    expect(store.fieldErrors).toEqual({})
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('takes over field errors from a rejected registration', async () => {
    vi.mocked(authApi.register).mockRejectedValue(
      new ApiError(400, 'Bitte Eingaben prüfen.', {
        username: 'Dieser Benutzername ist bereits vergeben.',
      }),
    )
    const store = useSessionStore()

    const ok = await store.register({
      username: 'demo',
      password: 'demo1234',
      password_confirmation: 'demo1234',
    })

    expect(ok).toBe(false)
    expect(store.error).toBe('Bitte Eingaben prüfen.')
    expect(store.fieldErrors).toEqual({
      username: 'Dieser Benutzername ist bereits vergeben.',
    })
    expect(store.token).toBeNull()
  })

  it('clears token, user and storage on logout', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ token: 'abc123', user: USER })
    vi.mocked(authApi.logout).mockResolvedValue(undefined)
    const store = useSessionStore()
    await store.login({ username: 'demo', password: 'demo1234' })

    await store.logout()

    expect(vi.mocked(authApi.logout)).toHaveBeenCalledTimes(1)
    expect(store.token).toBeNull()
    expect(store.user).toBeNull()
    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('logs out locally even when the server rejects the logout', async () => {
    localStorage.setItem(TOKEN_KEY, 'abc123')
    vi.mocked(authApi.logout).mockRejectedValue(new ApiError(500, 'Serverfehler'))
    const store = useSessionStore()

    await store.logout()

    expect(store.token).toBeNull()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('loads the account for the stored token', async () => {
    localStorage.setItem(TOKEN_KEY, 'abc123')
    vi.mocked(authApi.fetchMe).mockResolvedValue({ user: USER })
    const store = useSessionStore()

    await store.loadUser()

    expect(store.token).toBe('abc123')
    expect(store.user).toEqual(USER)
    expect(store.isAuthenticated).toBe(true)
    expect(store.loading).toBe(false)
  })

  it('does not ask for the account without a token', async () => {
    const store = useSessionStore()

    await store.loadUser()

    expect(vi.mocked(authApi.fetchMe)).not.toHaveBeenCalled()
    expect(store.user).toBeNull()
  })

  it('resets the session on an expired login', async () => {
    localStorage.setItem(TOKEN_KEY, 'altes-token')
    vi.mocked(authApi.fetchMe).mockRejectedValue(
      new ApiError(401, 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.', {}, true),
    )
    const store = useSessionStore()

    await store.loadUser()

    expect(store.token).toBeNull()
    expect(store.user).toBeNull()
    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })
})
