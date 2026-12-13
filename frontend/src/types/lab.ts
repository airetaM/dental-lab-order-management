/** Shapes of the lab endpoints under `/api/labs/`. */

export interface Lab {
  id: number
  name: string
  customer_number: string
  city: string
  contact_person: string
  active: boolean
}

/** Lab as included in an order. */
export interface LabSummary {
  id: number
  name: string
  customer_number: string
}
