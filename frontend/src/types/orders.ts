/** Shapes of the order and metrics endpoints under `/api/`. */

import type { LabSummary } from './lab'

export type OrderStatus =
  | 'received'
  | 'checked'
  | 'in_production'
  | 'rework'
  | 'shipped'
  | 'completed'
  | 'cancelled'

export type Priority = 'normal' | 'express'

export interface StatusEvent {
  id: number
  /** Empty when the event has no previous status (start event). */
  from_status: OrderStatus | ''
  from_status_display: string
  to_status: OrderStatus
  to_status_display: string
  comment: string
  created_at: string
}

/** Queue row as returned by `GET /api/orders/`. */
export interface Order {
  id: number
  order_number: string
  lab: LabSummary
  indication: string
  indication_display: string
  material: string
  material_display: string
  process: string
  process_display: string
  stl_mouth_situation: string
  stl_construction: string
  dental_aid: string
  angulation_degrees: number | null
  priority: Priority
  priority_display: string
  requested_date: string
  status: OrderStatus
  status_display: string
  comment: string
  created_at: string
  updated_at: string
  completed_at: string | null
}

/** `GET /api/orders/<order_number>/` and the response to a status change. */
export interface OrderDetail extends Order {
  events: StatusEvent[]
}

/** Input for `POST /api/orders/`. */
export interface NewOrder {
  lab: number
  indication: string
  material: string
  process: string
  stl_mouth_situation: string
  stl_construction: string
  dental_aid: string
  angulation_degrees?: number | null
  priority: Priority
  requested_date: string
  comment: string
}

/** Query parameters of the order list. Empty/missing values are not sent. */
export interface OrderFilter {
  status?: OrderStatus[]
  process?: string
  material?: string
  indication?: string
  priority?: Priority
  lab?: number
  search?: string
  overdue?: boolean
  ordering?: string
  page?: number
}

/** Response shape of paginated lists. */
export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

/** `GET /api/metrics/`. */
export interface Metrics {
  open_by_status: Record<string, number>
  open_total: number
  express_open: number
  express_share: number
  overdue: number
  lead_time_days: number | null
}
