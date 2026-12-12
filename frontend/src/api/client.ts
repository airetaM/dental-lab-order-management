import axios, { type AxiosInstance } from 'axios'
import { apiBasisUrl } from '@/config'

/** Schlüssel, unter dem das Token im `localStorage` liegt. */
export const TOKEN_SCHLUESSEL = 'laborqueue.token'

/**
 * Einheitlicher Fehler aller API-Aufrufe.
 *
 * - `message` ist eine deutsche Meldung, die direkt angezeigt werden kann.
 * - `felder` enthält Feldfehler aus `400`-Antworten, bereits zu Text zusammengefasst.
 * - `istSitzungAbgelaufen` markiert ein `401`.
 */
export class ApiFehler extends Error {
  readonly status: number
  readonly felder: Record<string, string>
  readonly istSitzungAbgelaufen: boolean

  constructor(
    status: number,
    meldung: string,
    felder: Record<string, string> = {},
    istSitzungAbgelaufen = false,
  ) {
    super(meldung)
    this.name = 'ApiFehler'
    this.status = status
    this.felder = felder
    this.istSitzungAbgelaufen = istSitzungAbgelaufen
  }
}

/** Anzeigeform eines Fehlers für Stores und Ansichten. */
export interface Fehleranzeige {
  meldung: string
  felder: Record<string, string>
}

/** Wandelt einen beliebigen Fehler in die Anzeigeform um. */
export function fehleranzeige(e: unknown): Fehleranzeige {
  if (e instanceof ApiFehler) {
    return { meldung: e.message, felder: e.felder }
  }
  return { meldung: 'Unbekannter Fehler. Bitte erneut versuchen.', felder: {} }
}

/** Lesen, Schreiben und Löschen des Tokens – einziger Zugriff auf den Speicher. */
export const tokenSpeicher = {
  lies(): string | null {
    return localStorage.getItem(TOKEN_SCHLUESSEL)
  },
  schreibe(token: string): void {
    localStorage.setItem(TOKEN_SCHLUESSEL, token)
  },
  loesche(): void {
    localStorage.removeItem(TOKEN_SCHLUESSEL)
  },
}

/** Wird vom Sitzungs-Store gesetzt, damit ein `401` die Sitzung beenden kann. */
let beiNichtAngemeldet: () => void = () => {}

export function registriereSitzungsende(rueckruf: () => void): void {
  beiNichtAngemeldet = rueckruf
}

const NETZWERK_MELDUNG = 'Der Server ist nicht erreichbar. Läuft das Backend?'
const SITZUNG_ABGELAUFEN = 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.'
const SERVER_MELDUNG =
  'Der Server konnte die Anfrage nicht verarbeiten. Bitte später erneut versuchen.'
const STANDARD_MELDUNG = 'Die Anfrage ist fehlgeschlagen.'

function alsText(wert: unknown): string | null {
  if (typeof wert === 'string') {
    const text = wert.trim()
    return text === '' ? null : text
  }
  if (Array.isArray(wert)) {
    const teile = wert
      .map((teil) => alsText(teil))
      .filter((teil): teil is string => teil !== null)
    return teile.length > 0 ? teile.join(' ') : null
  }
  return null
}

function normalisiere(e: unknown): ApiFehler {
  if (e instanceof ApiFehler) return e

  if (!axios.isAxiosError(e)) {
    return new ApiFehler(0, STANDARD_MELDUNG)
  }
  if (!e.response) {
    return new ApiFehler(0, NETZWERK_MELDUNG)
  }

  const status = e.response.status
  const koerper: unknown = e.response.data
  const felder: Record<string, string> = {}
  let allgemein: string | null = null

  if (koerper !== null && typeof koerper === 'object' && !Array.isArray(koerper)) {
    for (const [feld, wert] of Object.entries(koerper as Record<string, unknown>)) {
      const text = alsText(wert)
      if (text === null) continue
      if (feld === 'detail' || feld === 'non_field_errors') {
        allgemein = allgemein === null ? text : `${allgemein} ${text}`
      } else {
        felder[feld] = text
      }
    }
  } else {
    allgemein = alsText(koerper)
  }

  const istSitzungAbgelaufen = status === 401
  const meldung =
    allgemein ??
    (istSitzungAbgelaufen
      ? SITZUNG_ABGELAUFEN
      : status >= 500
        ? SERVER_MELDUNG
        : STANDARD_MELDUNG)

  return new ApiFehler(status, meldung, felder, istSitzungAbgelaufen)
}

const http: AxiosInstance = axios.create({
  baseURL: apiBasisUrl,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((konfiguration) => {
  const token = tokenSpeicher.lies()
  if (token) {
    konfiguration.headers.Authorization = `Token ${token}`
  }
  return konfiguration
})

http.interceptors.response.use(
  (antwort) => antwort,
  (fehler: unknown) => {
    if (axios.isAxiosError(fehler) && fehler.response?.status === 401) {
      tokenSpeicher.loesche()
      beiNichtAngemeldet()
    }
    return Promise.reject(fehler)
  },
)

export interface AnfrageOptionen {
  methode?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  daten?: unknown
  signal?: AbortSignal
}

/**
 * Einziger Exportweg für HTTP-Aufrufe. Liefert die typisierte Antwort oder wirft
 * einen `ApiFehler` mit deutscher Meldung und Feldfehlern.
 */
export async function anfrage<T>(pfad: string, optionen: AnfrageOptionen = {}): Promise<T> {
  try {
    const antwort = await http.request<T>({
      url: pfad,
      method: optionen.methode ?? 'GET',
      data: optionen.daten,
      signal: optionen.signal,
    })
    return antwort.data
  } catch (e: unknown) {
    throw normalisiere(e)
  }
}
