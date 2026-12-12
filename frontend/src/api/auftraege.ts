import { anfrage } from './client'
import type {
  Auftrag,
  AuftragDetail,
  AuftragFilter,
  NeuerAuftrag,
  Paginiert,
  Status,
} from '@/types/auftraege'

function setzeParameter(
  parameter: URLSearchParams,
  name: string,
  wert: string | undefined,
): void {
  const bereinigt = wert?.trim()
  if (bereinigt) parameter.set(name, bereinigt)
}

/** Baut den Query-String der Auftragsliste. Leere Werte werden weggelassen. */
export function zuQuery(filter: AuftragFilter): string {
  const parameter = new URLSearchParams()

  const status = filter.status ?? []
  if (status.length > 0) parameter.set('status', status.join(','))

  setzeParameter(parameter, 'verfahren', filter.verfahren)
  setzeParameter(parameter, 'material', filter.material)
  setzeParameter(parameter, 'indikation', filter.indikation)
  setzeParameter(parameter, 'prioritaet', filter.prioritaet)
  setzeParameter(parameter, 'suche', filter.suche)
  setzeParameter(parameter, 'ordering', filter.ordering)

  if (filter.labor !== undefined) parameter.set('labor', String(filter.labor))
  if (filter.ueberfaellig === true) parameter.set('ueberfaellig', 'true')
  if (filter.page !== undefined && filter.page > 1) parameter.set('page', String(filter.page))

  const query = parameter.toString()
  return query === '' ? '' : `?${query}`
}

/** `GET /api/auftraege/` – paginierte Queue mit Filtern, Suche und Sortierung. */
export const ladeAuftraege = (
  filter: AuftragFilter = {},
  signal?: AbortSignal,
): Promise<Paginiert<Auftrag>> =>
  anfrage<Paginiert<Auftrag>>(`/auftraege/${zuQuery(filter)}`, { signal })

/** `GET /api/auftraege/<auftragsnummer>/` – ein Auftrag mit Ereignisverlauf. */
export const ladeAuftrag = (auftragsnummer: string): Promise<AuftragDetail> =>
  anfrage<AuftragDetail>(`/auftraege/${encodeURIComponent(auftragsnummer)}/`)

/** `POST /api/auftraege/` – legt einen Auftrag an. */
export const legeAuftragAn = (daten: NeuerAuftrag): Promise<AuftragDetail> =>
  anfrage<AuftragDetail>('/auftraege/', { methode: 'POST', daten })

/** `POST /api/auftraege/<auftragsnummer>/status/` – wechselt den Status. */
export const wechsleStatus = (
  auftragsnummer: string,
  status: Status,
  kommentar: string,
): Promise<AuftragDetail> =>
  anfrage<AuftragDetail>(`/auftraege/${encodeURIComponent(auftragsnummer)}/status/`, {
    methode: 'POST',
    daten: { status, kommentar },
  })
