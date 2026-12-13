import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSitzungStore } from './sitzung'
import { ApiFehler, TOKEN_SCHLUESSEL } from '@/api/client'
import * as authApi from '@/api/auth'

vi.mock('@/api/auth', () => ({
  anmelden: vi.fn(),
  registrieren: vi.fn(),
  abmelden: vi.fn(),
  ladeIch: vi.fn(),
}))

const BENUTZER = { id: 1, benutzername: 'demo' }

describe('Sitzungs-Store', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('setzt beim Anmelden Token und Benutzer und speichert das Token', async () => {
    vi.mocked(authApi.anmelden).mockResolvedValue({ token: 'abc123', benutzer: BENUTZER })
    const store = useSitzungStore()

    const erfolg = await store.anmelden({ benutzername: 'demo', passwort: 'demo1234' })

    expect(erfolg).toBe(true)
    expect(store.token).toBe('abc123')
    expect(store.benutzer).toEqual(BENUTZER)
    expect(store.istAngemeldet).toBe(true)
    expect(store.laden).toBe(false)
    expect(localStorage.getItem(TOKEN_SCHLUESSEL)).toBe('abc123')
  })

  it('meldet ein falsches Passwort und setzt kein Token', async () => {
    vi.mocked(authApi.anmelden).mockRejectedValue(
      new ApiFehler(401, 'Benutzername oder Passwort ist falsch.'),
    )
    const store = useSitzungStore()

    const erfolg = await store.anmelden({ benutzername: 'demo', passwort: 'falsch' })

    expect(erfolg).toBe(false)
    expect(store.token).toBeNull()
    expect(store.benutzer).toBeNull()
    expect(store.istAngemeldet).toBe(false)
    expect(store.fehler).toBe('Benutzername oder Passwort ist falsch.')
    expect(store.feldFehler).toEqual({})
    expect(localStorage.getItem(TOKEN_SCHLUESSEL)).toBeNull()
  })

  it('übernimmt Feldfehler einer abgelehnten Registrierung', async () => {
    vi.mocked(authApi.registrieren).mockRejectedValue(
      new ApiFehler(400, 'Bitte Eingaben prüfen.', {
        benutzername: 'Dieser Benutzername ist bereits vergeben.',
      }),
    )
    const store = useSitzungStore()

    const erfolg = await store.registrieren({
      benutzername: 'demo',
      passwort: 'demo1234',
      passwort_wiederholung: 'demo1234',
    })

    expect(erfolg).toBe(false)
    expect(store.fehler).toBe('Bitte Eingaben prüfen.')
    expect(store.feldFehler).toEqual({
      benutzername: 'Dieser Benutzername ist bereits vergeben.',
    })
    expect(store.token).toBeNull()
  })

  it('räumt beim Abmelden Token, Benutzer und Speicher', async () => {
    vi.mocked(authApi.anmelden).mockResolvedValue({ token: 'abc123', benutzer: BENUTZER })
    vi.mocked(authApi.abmelden).mockResolvedValue(undefined)
    const store = useSitzungStore()
    await store.anmelden({ benutzername: 'demo', passwort: 'demo1234' })

    await store.abmelden()

    expect(vi.mocked(authApi.abmelden)).toHaveBeenCalledTimes(1)
    expect(store.token).toBeNull()
    expect(store.benutzer).toBeNull()
    expect(store.istAngemeldet).toBe(false)
    expect(localStorage.getItem(TOKEN_SCHLUESSEL)).toBeNull()
  })

  it('meldet auch dann lokal ab, wenn der Server die Abmeldung ablehnt', async () => {
    localStorage.setItem(TOKEN_SCHLUESSEL, 'abc123')
    vi.mocked(authApi.abmelden).mockRejectedValue(new ApiFehler(500, 'Serverfehler'))
    const store = useSitzungStore()

    await store.abmelden()

    expect(store.token).toBeNull()
    expect(localStorage.getItem(TOKEN_SCHLUESSEL)).toBeNull()
  })

  it('lädt das Konto zum gespeicherten Token', async () => {
    localStorage.setItem(TOKEN_SCHLUESSEL, 'abc123')
    vi.mocked(authApi.ladeIch).mockResolvedValue({ benutzer: BENUTZER })
    const store = useSitzungStore()

    await store.kontoLaden()

    expect(store.token).toBe('abc123')
    expect(store.benutzer).toEqual(BENUTZER)
    expect(store.istAngemeldet).toBe(true)
    expect(store.laden).toBe(false)
  })

  it('fragt ohne Token nicht nach dem Konto', async () => {
    const store = useSitzungStore()

    await store.kontoLaden()

    expect(vi.mocked(authApi.ladeIch)).not.toHaveBeenCalled()
    expect(store.benutzer).toBeNull()
  })

  it('setzt die Sitzung bei einer abgelaufenen Anmeldung zurück', async () => {
    localStorage.setItem(TOKEN_SCHLUESSEL, 'altes-token')
    vi.mocked(authApi.ladeIch).mockRejectedValue(
      new ApiFehler(401, 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.', {}, true),
    )
    const store = useSitzungStore()

    await store.kontoLaden()

    expect(store.token).toBeNull()
    expect(store.benutzer).toBeNull()
    expect(store.istAngemeldet).toBe(false)
    expect(localStorage.getItem(TOKEN_SCHLUESSEL)).toBeNull()
  })
})
