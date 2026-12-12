/**
 * Zentrale Frontend-Konfiguration.
 *
 * Diese Datei ist die einzige Stelle, an der Zugangsdaten des Testkontos und
 * der Fallback der API-Basis-URL stehen.
 */

const FALLBACK_API_BASIS = 'http://localhost:8000/api'

/** Basis-URL aller API-Aufrufe, aus `VITE_API_BASE_URL` mit lokalem Fallback. */
export const apiBasisUrl: string = import.meta.env.VITE_API_BASE_URL ?? FALLBACK_API_BASIS

/**
 * Zugangsdaten des Testkontos aus `seed_demo`.
 * Sie gehören ausschließlich hierher, damit Demo-Button und Seed nicht auseinanderlaufen.
 */
export const DEMO_ZUGANG = {
  benutzername: 'demo',
  passwort: 'demo1234',
} as const
