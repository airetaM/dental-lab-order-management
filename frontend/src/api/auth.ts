import { anfrage } from './client'
import type { AnmeldeDaten, Benutzer, Sitzung } from '@/types/auth'

/** Legt ein Konto an und liefert direkt ein Token. */
export const registrieren = (daten: AnmeldeDaten): Promise<Sitzung> =>
  anfrage<Sitzung>('/auth/registrieren/', { methode: 'POST', daten })

/** Prüft die Zugangsdaten und liefert das Token. */
export const anmelden = (daten: AnmeldeDaten): Promise<Sitzung> =>
  anfrage<Sitzung>('/auth/anmelden/', { methode: 'POST', daten })

/** Macht das Token serverseitig ungültig. */
export const abmelden = (): Promise<void> =>
  anfrage<void>('/auth/abmelden/', { methode: 'POST' })

/** Liefert das Konto zum gespeicherten Token. */
export const ladeIch = (): Promise<{ benutzer: Benutzer }> =>
  anfrage<{ benutzer: Benutzer }>('/auth/ich/')
