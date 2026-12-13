import type { OrderStatus } from '@/types/orders'

/**
 * Natural order of statuses in the production flow.
 *
 * Only a display order for filters and sorting. Which transitions are allowed
 * is decided exclusively by the backend.
 */
export const STATUS_ORDER: OrderStatus[] = [
  'received',
  'checked',
  'in_production',
  'rework',
  'shipped',
  'completed',
  'cancelled',
]
