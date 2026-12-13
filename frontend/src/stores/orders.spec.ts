import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useOrdersStore } from './orders'
import { ApiError } from '@/api/client'
import type { Metrics, Order, OrderDetail, Paginated } from '@/types/orders'
import type { Lab } from '@/types/lab'
import * as ordersApi from '@/api/orders'
import * as metricsApi from '@/api/metrics'
import * as labsApi from '@/api/labs'

vi.mock('@/api/orders', () => ({
  fetchOrders: vi.fn(),
  fetchOrder: vi.fn(),
  createOrder: vi.fn(),
  changeStatus: vi.fn(),
}))

vi.mock('@/api/metrics', () => ({
  fetchMetrics: vi.fn(),
}))

vi.mock('@/api/labs', () => ({
  fetchLabs: vi.fn(),
}))

function makeOrder(part: Partial<Order> = {}): Order {
  return {
    id: 1,
    order_number: 'AU-2026-0001',
    lab: { id: 1, name: 'Labor Nordlicht', customer_number: 'L-1001' },
    indication: 'crown',
    indication_display: 'Krone',
    material: 'zirconia_ml',
    material_display: 'Zirkon ML',
    process: 'milling',
    process_display: 'Fräsen',
    stl_mouth_situation: '',
    stl_construction: '',
    dental_aid: 'Krone 16',
    angulation_degrees: null,
    priority: 'normal',
    priority_display: 'Normal',
    requested_date: '2026-12-20',
    status: 'received',
    status_display: 'Eingegangen',
    comment: '',
    created_at: '2026-12-10T09:00:00Z',
    updated_at: '2026-12-10T09:00:00Z',
    completed_at: null,
    ...part,
  }
}

function makeDetail(part: Partial<OrderDetail> = {}): OrderDetail {
  return { ...makeOrder(), events: [], ...part }
}

function page<T>(entries: T[] = []): Paginated<T> {
  return {
    count: entries.length,
    next: null,
    previous: null,
    results: entries,
  }
}

function makeMetrics(): Metrics {
  return {
    open_by_status: { received: 1 },
    open_total: 1,
    express_open: 0,
    express_share: 0,
    overdue: 0,
    lead_time_days: null,
  }
}

describe('orders store', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(page())
    vi.mocked(metricsApi.fetchMetrics).mockResolvedValue(makeMetrics())
    vi.mocked(labsApi.fetchLabs).mockResolvedValue(page<Lab>())
    setActivePinia(createPinia())
  })

  it('loads the list and takes over count and page links', async () => {
    const orders = [makeOrder(), makeOrder({ id: 2, order_number: 'AU-2026-0002' })]
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue({
      count: 42,
      next: 'http://localhost:8000/api/orders/?page=2',
      previous: null,
      results: orders,
    })
    const store = useOrdersStore()

    await store.loadOrders()

    expect(store.orders).toEqual(orders)
    expect(store.total).toBe(42)
    expect(store.nextPage).toBe('http://localhost:8000/api/orders/?page=2')
    expect(store.previousPage).toBeNull()
    expect(store.hasOrders).toBe(true)
    expect(store.isEmpty).toBe(false)
    expect(store.loading).toBe(false)
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(1)
  })

  it('sets the message and clears the list on a load error', async () => {
    vi.mocked(ordersApi.fetchOrders).mockRejectedValue(new ApiError(500, 'Serverfehler'))
    const store = useOrdersStore()

    await store.loadOrders()

    expect(store.error).toBe('Serverfehler')
    expect(store.orders).toEqual([])
    expect(store.total).toBe(0)
    expect(store.nextPage).toBeNull()
    expect(store.isEmpty).toBe(false)
    expect(store.loading).toBe(false)
  })

  it('loads a detail and opens it', async () => {
    const detail = makeDetail({ status: 'checked', status_display: 'Geprüft' })
    vi.mocked(ordersApi.fetchOrder).mockResolvedValue(detail)
    const store = useOrdersStore()

    await store.loadDetail('AU-2026-0001')

    expect(vi.mocked(ordersApi.fetchOrder)).toHaveBeenCalledWith('AU-2026-0001')
    expect(store.detailNumber).toBe('AU-2026-0001')
    expect(store.selected).toEqual(detail)
    expect(store.detailLoading).toBe(false)
    expect(store.detailError).toBe('')
  })

  it('reports a detail error without losing the reference', async () => {
    vi.mocked(ordersApi.fetchOrder).mockRejectedValue(new ApiError(404, 'Nicht gefunden.'))
    const store = useOrdersStore()

    await store.loadDetail('AU-2026-9999')

    expect(store.detailNumber).toBe('AU-2026-9999')
    expect(store.selected).toBeNull()
    expect(store.detailError).toBe('Nicht gefunden.')
    expect(store.detailLoading).toBe(false)
  })

  it('takes over the detail on a status change and reloads list and metrics', async () => {
    const store = useOrdersStore()
    vi.mocked(ordersApi.fetchOrder).mockResolvedValue(makeDetail())
    await store.loadDetail('AU-2026-0001')

    const updated = makeDetail({ status: 'in_production', status_display: 'In Fertigung' })
    vi.mocked(ordersApi.changeStatus).mockResolvedValue(updated)
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(page([updated]))
    vi.mocked(ordersApi.fetchOrders).mockClear()
    vi.mocked(metricsApi.fetchMetrics).mockClear()

    const ok = await store.changeStatus('AU-2026-0001', 'in_production', 'Freigegeben')

    expect(ok).toBe(true)
    expect(vi.mocked(ordersApi.changeStatus)).toHaveBeenCalledWith(
      'AU-2026-0001',
      'in_production',
      'Freigegeben',
    )
    expect(store.selected?.status).toBe('in_production')
    expect(store.selected?.status_display).toBe('In Fertigung')
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(metricsApi.fetchMetrics)).toHaveBeenCalledTimes(1)
    expect(store.orders).toEqual([updated])
    expect(store.changingStatus).toBe(false)
    expect(store.detailError).toBe('')
  })

  it('reports a forbidden status change on the detail without clearing the list', async () => {
    const store = useOrdersStore()
    vi.mocked(ordersApi.fetchOrder).mockResolvedValue(makeDetail())
    await store.loadDetail('AU-2026-0001')

    vi.mocked(ordersApi.changeStatus).mockRejectedValue(
      new ApiError(400, 'Dieser Statuswechsel ist nicht erlaubt.'),
    )

    const ok = await store.changeStatus('AU-2026-0001', 'completed')

    expect(ok).toBe(false)
    expect(store.detailError).toBe('Dieser Statuswechsel ist nicht erlaubt.')
    expect(store.changingStatus).toBe(false)
    expect(store.selected?.status).toBe('received')
  })

  it('returns the new order on create and updates the list', async () => {
    const newOrder = makeDetail({ id: 7, order_number: 'AU-2026-0007' })
    vi.mocked(ordersApi.createOrder).mockResolvedValue(newOrder)
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(page([newOrder]))
    const store = useOrdersStore()

    const result = await store.createOrder({
      lab: 1,
      indication: 'crown',
      material: 'zirconia_ml',
      process: 'milling',
      stl_mouth_situation: '',
      stl_construction: '',
      dental_aid: 'Krone 16',
      priority: 'normal',
      requested_date: '2026-12-20',
      comment: '',
    })

    expect(result).toEqual(newOrder)
    expect(store.createLoading).toBe(false)
    expect(store.createError).toBe('')
    expect(store.createFieldErrors).toEqual({})
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(metricsApi.fetchMetrics)).toHaveBeenCalledTimes(1)
    expect(store.orders).toEqual([newOrder])
  })

  it('creates nothing on an error and shows the field errors on the form', async () => {
    vi.mocked(ordersApi.createOrder).mockRejectedValue(
      new ApiError(400, 'Bitte Eingaben prüfen.', {
        dental_aid: 'Bitte die Zahnhilfe angeben.',
      }),
    )
    const store = useOrdersStore()

    const result = await store.createOrder({
      lab: 1,
      indication: 'crown',
      material: 'zirconia_ml',
      process: 'milling',
      stl_mouth_situation: '',
      stl_construction: '',
      dental_aid: '',
      priority: 'normal',
      requested_date: '2026-12-20',
      comment: '',
    })

    expect(result).toBeNull()
    expect(store.createLoading).toBe(false)
    expect(store.createError).toBe('Bitte Eingaben prüfen.')
    expect(store.createFieldErrors).toEqual({ dental_aid: 'Bitte die Zahnhilfe angeben.' })
    expect(vi.mocked(ordersApi.fetchOrders)).not.toHaveBeenCalled()
  })
})
