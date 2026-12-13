import { request } from './client'
import type {
  NewOrder,
  Order,
  OrderDetail,
  OrderFilter,
  OrderStatus,
  Paginated,
} from '@/types/orders'

function setParam(params: URLSearchParams, name: string, value: string | undefined): void {
  const trimmed = value?.trim()
  if (trimmed) params.set(name, trimmed)
}

/** Builds the query string of the order list. Empty values are omitted. */
export function buildQuery(filter: OrderFilter): string {
  const params = new URLSearchParams()

  const status = filter.status ?? []
  if (status.length > 0) params.set('status', status.join(','))

  setParam(params, 'process', filter.process)
  setParam(params, 'material', filter.material)
  setParam(params, 'indication', filter.indication)
  setParam(params, 'priority', filter.priority)
  setParam(params, 'search', filter.search)
  setParam(params, 'ordering', filter.ordering)

  if (filter.lab !== undefined) params.set('lab', String(filter.lab))
  if (filter.overdue === true) params.set('overdue', 'true')
  if (filter.page !== undefined && filter.page > 1) params.set('page', String(filter.page))

  const query = params.toString()
  return query === '' ? '' : `?${query}`
}

/** `GET /api/orders/` – paginated queue with filters, search and ordering. */
export const fetchOrders = (
  filter: OrderFilter = {},
  signal?: AbortSignal,
): Promise<Paginated<Order>> =>
  request<Paginated<Order>>(`/orders/${buildQuery(filter)}`, { signal })

/** `GET /api/orders/<order_number>/` – one order with its event history. */
export const fetchOrder = (orderNumber: string): Promise<OrderDetail> =>
  request<OrderDetail>(`/orders/${encodeURIComponent(orderNumber)}/`)

/** `POST /api/orders/` – creates an order. */
export const createOrder = (data: NewOrder): Promise<OrderDetail> =>
  request<OrderDetail>('/orders/', { method: 'POST', data })

/** `POST /api/orders/<order_number>/status/` – changes the status. */
export const changeStatus = (
  orderNumber: string,
  status: OrderStatus,
  comment: string,
): Promise<OrderDetail> =>
  request<OrderDetail>(`/orders/${encodeURIComponent(orderNumber)}/status/`, {
    method: 'POST',
    data: { status, comment },
  })
