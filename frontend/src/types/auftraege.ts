/** Formen der Auftrags- und Kennzahlen-Endpunkte unter `/api/`. */

import type { LaborKurz } from './labor'

export type Status =
  | 'eingegangen'
  | 'geprueft'
  | 'in_fertigung'
  | 'nacharbeit'
  | 'versandt'
  | 'abgeschlossen'
  | 'storniert'

export type Prioritaet = 'normal' | 'express'

export interface StatusEreignis {
  id: number
  /** Leer, wenn das Ereignis keinen Vorgängerstatus hat (Start-Ereignis). */
  von_status: Status | ''
  von_status_anzeige: string
  nach_status: Status
  nach_status_anzeige: string
  kommentar: string
  erstellt_am: string
}

/** Zeile der Queue, wie sie `GET /api/auftraege/` liefert. */
export interface Auftrag {
  id: number
  auftragsnummer: string
  labor: LaborKurz
  indikation: string
  indikation_anzeige: string
  material: string
  material_anzeige: string
  verfahren: string
  verfahren_anzeige: string
  stl_mundsituation: string
  stl_konstruktion: string
  zahnhilfe: string
  angulation_grad: number | null
  prioritaet: Prioritaet
  prioritaet_anzeige: string
  wunschtermin: string
  status: Status
  status_anzeige: string
  kommentar: string
  erstellt_am: string
  geaendert_am: string
  abgeschlossen_am: string | null
}

/** `GET /api/auftraege/<auftragsnummer>/` und die Antwort auf Statuswechsel. */
export interface AuftragDetail extends Auftrag {
  ereignisse: StatusEreignis[]
}

/** Eingabe für `POST /api/auftraege/`. */
export interface NeuerAuftrag {
  labor: number
  indikation: string
  material: string
  verfahren: string
  stl_mundsituation: string
  stl_konstruktion: string
  zahnhilfe: string
  angulation_grad?: number | null
  prioritaet: Prioritaet
  wunschtermin: string
  kommentar: string
}

/** Query-Parameter der Auftragsliste. Leere/fehlende Werte werden nicht gesendet. */
export interface AuftragFilter {
  status?: Status[]
  verfahren?: string
  material?: string
  indikation?: string
  prioritaet?: Prioritaet
  labor?: number
  suche?: string
  ueberfaellig?: boolean
  ordering?: string
  page?: number
}

/** Antwortform der paginierten Listen. */
export interface Paginiert<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

/** `GET /api/kennzahlen/`. */
export interface Kennzahlen {
  offen_je_status: Record<string, number>
  offen_gesamt: number
  express_offen: number
  express_anteil: number
  ueberfaellig: number
  durchlaufzeit_tage: number | null
}
