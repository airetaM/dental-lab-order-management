/**
 * Central frontend configuration.
 *
 * This file is the only place for the test account credentials and the API
 * base URL fallback.
 */

const FALLBACK_API_BASE = 'http://localhost:8000/api'

/** Base URL of all API calls, from `VITE_API_BASE_URL` with a local fallback. */
export const apiBaseUrl: string = import.meta.env.VITE_API_BASE_URL ?? FALLBACK_API_BASE

/**
 * Credentials of the test account from `seed_demo`.
 * They belong exclusively here so the demo button and the seed do not drift apart.
 */
export const DEMO_CREDENTIALS = {
  username: 'demo',
  password: 'demo1234',
} as const
