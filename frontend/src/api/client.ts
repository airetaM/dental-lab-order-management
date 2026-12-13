import axios, { type AxiosInstance } from 'axios'
import { apiBaseUrl } from '@/config'

/** Key under which the token is stored in `localStorage`. */
export const TOKEN_KEY = 'laborqueue.token'

/**
 * Uniform error for all API calls.
 *
 * - `message` is a German message that can be displayed directly.
 * - `fields` contains field errors from `400` responses, already joined into text.
 * - `isSessionExpired` marks a `401`.
 */
export class ApiError extends Error {
  readonly status: number
  readonly fields: Record<string, string>
  readonly isSessionExpired: boolean

  constructor(
    status: number,
    message: string,
    fields: Record<string, string> = {},
    isSessionExpired = false,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
    this.isSessionExpired = isSessionExpired
  }
}

/** Display form of an error for stores and views. */
export interface ErrorDisplay {
  message: string
  fields: Record<string, string>
}

/** Converts any error into the display form. */
export function toErrorDisplay(error: unknown): ErrorDisplay {
  if (error instanceof ApiError) {
    return { message: error.message, fields: error.fields }
  }
  return { message: 'Unbekannter Fehler. Bitte erneut versuchen.', fields: {} }
}

/** Read, write and clear the token – the only access to storage. */
export const tokenStorage = {
  read(): string | null {
    return localStorage.getItem(TOKEN_KEY)
  },
  write(token: string): void {
    localStorage.setItem(TOKEN_KEY, token)
  },
  clear(): void {
    localStorage.removeItem(TOKEN_KEY)
  },
}

/** Set by the session store so a `401` can end the session. */
let onUnauthorized: () => void = () => {}

export function registerSessionExpiry(callback: () => void): void {
  onUnauthorized = callback
}

const NETWORK_MESSAGE = 'Der Server ist nicht erreichbar. Läuft das Backend?'
const SESSION_EXPIRED = 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.'
const SERVER_MESSAGE =
  'Der Server konnte die Anfrage nicht verarbeiten. Bitte später erneut versuchen.'
const DEFAULT_MESSAGE = 'Die Anfrage ist fehlgeschlagen.'

function asText(value: unknown): string | null {
  if (typeof value === 'string') {
    const text = value.trim()
    return text === '' ? null : text
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((part) => asText(part))
      .filter((part): part is string => part !== null)
    return parts.length > 0 ? parts.join(' ') : null
  }
  return null
}

function normalize(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  if (!axios.isAxiosError(error)) {
    return new ApiError(0, DEFAULT_MESSAGE)
  }
  if (!error.response) {
    return new ApiError(0, NETWORK_MESSAGE)
  }

  const status = error.response.status
  const body: unknown = error.response.data
  const fields: Record<string, string> = {}
  let general: string | null = null

  if (body !== null && typeof body === 'object' && !Array.isArray(body)) {
    for (const [field, value] of Object.entries(body as Record<string, unknown>)) {
      const text = asText(value)
      if (text === null) continue
      if (field === 'detail' || field === 'non_field_errors') {
        general = general === null ? text : `${general} ${text}`
      } else {
        fields[field] = text
      }
    }
  } else {
    general = asText(body)
  }

  const isSessionExpired = status === 401
  const message =
    general ??
    (isSessionExpired
      ? SESSION_EXPIRED
      : status >= 500
        ? SERVER_MESSAGE
        : DEFAULT_MESSAGE)

  return new ApiError(status, message, fields, isSessionExpired)
}

const http: AxiosInstance = axios.create({
  baseURL: apiBaseUrl,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config) => {
  const token = tokenStorage.read()
  if (token) {
    config.headers.Authorization = `Token ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      tokenStorage.clear()
      onUnauthorized()
    }
    return Promise.reject(error)
  },
)

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  data?: unknown
  signal?: AbortSignal
}

/**
 * The only export path for HTTP calls. Returns the typed response or throws an
 * `ApiError` with a German message and field errors.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    const response = await http.request<T>({
      url: path,
      method: options.method ?? 'GET',
      data: options.data,
      signal: options.signal,
    })
    return response.data
  } catch (error: unknown) {
    throw normalize(error)
  }
}
