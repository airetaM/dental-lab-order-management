import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import OrderDetail from './OrderDetail.vue'
import { ApiError } from '@/api/client'
import { useOrdersStore } from '@/stores/orders'
import type {
  Metrics,
  Order,
  OrderDetail as OrderDetailType,
  Paginated,
  StatusEvent,
} from '@/types/orders'
import * as ordersApi from '@/api/orders'
import * as metricsApi from '@/api/metrics'

vi.mock('@/api/orders', () => ({
  fetchOrders: vi.fn(),
  fetchOrder: vi.fn(),
  createOrder: vi.fn(),
  changeStatus: vi.fn(),
}))

vi.mock('@/api/metrics', () => ({
  fetchMetrics: vi.fn(),
}))

function makeOrder(part: Partial<Order> = {}): Order {
  return {
    id: 1,
    order_number: 'A-2026-0001',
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
    comment: 'Bitte bis Freitag.',
    created_at: '2026-12-10T09:00:00',
    updated_at: '2026-12-10T09:00:00',
    completed_at: null,
    ...part,
  }
}

function makeEvents(): StatusEvent[] {
  return [
    {
      id: 1,
      from_status: '',
      from_status_display: '',
      to_status: 'received',
      to_status_display: 'Eingegangen',
      comment: 'Auftrag angelegt',
      created_at: '2026-12-10T09:00:00',
    },
    {
      id: 2,
      from_status: 'received',
      from_status_display: 'Eingegangen',
      to_status: 'checked',
      to_status_display: 'Geprüft',
      comment: '',
      created_at: '2026-12-11T10:30:00',
    },
  ]
}

function makeDetail(part: Partial<OrderDetailType> = {}): OrderDetailType {
  return { ...makeOrder(), events: makeEvents(), ...part }
}

function emptyPage(): Paginated<Order> {
  return { count: 0, next: null, previous: null, results: [] }
}

function makeMetrics(): Metrics {
  return {
    open_by_status: {},
    open_total: 0,
    express_open: 0,
    express_share: 0,
    overdue: 0,
    lead_time_days: null,
  }
}

function buttonWithText(
  wrapper: { findAll(selector: string): DOMWrapper<Element>[] },
  text: string,
): DOMWrapper<Element> {
  const button = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!button) throw new Error(`Button "${text}" is missing`)
  return button
}

describe('OrderDetail', () => {
  let pinia: Pinia

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(emptyPage())
    vi.mocked(ordersApi.fetchOrder).mockResolvedValue(makeDetail())
    vi.mocked(ordersApi.changeStatus).mockResolvedValue(makeDetail())
    vi.mocked(metricsApi.fetchMetrics).mockResolvedValue(makeMetrics())
    pinia = createPinia()
    setActivePinia(pinia)
  })

  async function openDetail(detail: OrderDetailType = makeDetail()) {
    vi.mocked(ordersApi.fetchOrder).mockResolvedValue(detail)
    const store = useOrdersStore()
    await store.loadDetail(detail.order_number)
    return store
  }

  function mountView() {
    return mount(OrderDetail, { global: { plugins: [pinia] } })
  }

  it('shows the header data from the detail response', async () => {
    await openDetail()
    const wrapper = mountView()

    const text = wrapper.text()
    expect(text).toContain('Auftrag A-2026-0001')
    expect(text).toContain('Labor Nordlicht')
    expect(text).toContain('L-1001')
    expect(text).toContain('Krone')
    expect(text).toContain('Zirkon ML')
    expect(text).toContain('Fräsen')
    expect(text).toContain('Krone 16')
    expect(text).toContain('20.12.2026')
    expect(text).toContain('Bitte bis Freitag.')
    expect(text).toContain('09:00')
    expect(text).toContain('Eingegangen → Geprüft')
    expect(text).toContain('Auftrag angelegt')
  })

  it('renders an empty event history cleanly', async () => {
    await openDetail(makeDetail({ events: [] }))
    const wrapper = mountView()

    expect(wrapper.text()).toContain('Noch keine Ereignisse.')
  })

  it('sends target status and comment to the store and reports success', async () => {
    await openDetail()
    const wrapper = mountView()

    await wrapper.get('#detail-target-status').setValue('checked')
    await wrapper.get('#detail-comment').setValue('Freigegeben')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(vi.mocked(ordersApi.changeStatus)).toHaveBeenCalledWith(
      'A-2026-0001',
      'checked',
      'Freigegeben',
    )
    expect(wrapper.text()).toContain('Status gewechselt.')
    // The list is reloaded after the change.
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalled()
  })

  it('offers all statuses except the current one', async () => {
    await openDetail()
    const wrapper = mountView()

    const values = wrapper
      .findAll('#detail-target-status option')
      .map((option) => option.attributes('value'))
    expect(values).toContain('checked')
    expect(values).toContain('cancelled')
    expect(values).not.toContain('received')
  })

  it('shows API field errors at the affected field', async () => {
    vi.mocked(ordersApi.changeStatus).mockRejectedValue(
      new ApiError(400, 'Bitte Eingaben prüfen.', {
        comment: 'Für eine Stornierung ist ein Kommentar erforderlich.',
      }),
    )
    await openDetail()
    const wrapper = mountView()

    await wrapper.get('#detail-target-status').setValue('cancelled')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const field = wrapper.get('#detail-comment')
    expect(field.attributes('aria-invalid')).toBe('true')
    expect(field.attributes('aria-describedby')).toBe('detail-comment-error')
    expect(wrapper.get('#detail-comment-error').text()).toBe(
      'Für eine Stornierung ist ein Kommentar erforderlich.',
    )
  })

  it('shows load errors and reloads on request', async () => {
    vi.mocked(ordersApi.fetchOrder).mockRejectedValueOnce(
      new ApiError(0, 'Der Server ist nicht erreichbar. Läuft das Backend?'),
    )
    const store = useOrdersStore()
    await store.loadDetail('A-2026-0001')

    const wrapper = mountView()
    expect(wrapper.get('[role="alert"]').text()).toContain('Der Server ist nicht erreichbar.')

    vi.mocked(ordersApi.fetchOrder).mockResolvedValue(makeDetail())
    await buttonWithText(wrapper, 'Erneut versuchen').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Kopfdaten')
    expect(vi.mocked(ordersApi.fetchOrder)).toHaveBeenCalledTimes(2)
  })

  it('closes the detail via the close button', async () => {
    const store = await openDetail()
    const wrapper = mountView()

    await buttonWithText(wrapper, 'Schließen').trigger('click')

    expect(store.detailNumber).toBeNull()
    expect(store.selected).toBeNull()
  })
})
