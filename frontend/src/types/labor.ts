/** Formen der Labor-Endpunkte unter `/api/labore/`. */

export interface Labor {
  id: number
  name: string
  kundennummer: string
  ort: string
  ansprechpartner: string
  aktiv: boolean
}

/** Labor, wie es in einem Auftrag mitgeliefert wird. */
export interface LaborKurz {
  id: number
  name: string
  kundennummer: string
}
