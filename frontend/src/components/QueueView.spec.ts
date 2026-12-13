import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import QueueView from './QueueView.vue'
import { ApiError } from '@/api/client'
import type { Order, Paginated } from '@/types/orders'
import * as ordersApi from '@/api/orders'
import * as labsApi from '@/api/labs'

vi.mock('@/api/orders', () => ({
  fetchOrders: vi.fn(),
  fetchOrder: vi.fn(),
  createOrder: vi.fn(),
  changeStatus: vi.fn(),
}))

vi.mock('@/api/labs', () => ({
  fetchLabs: vi.fn(),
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
    comment: '',
    created_at: '2026-12-10T09:00:00Z',
    updated_at: '2026-12-10T09:00:00Z',
    completed_at: null,
    ...part,
  }
}

function page(orders: Order[] = []): Paginated<Order> {
  return {
    count: orders.length,
    next: null,
    previous: null,
    results: orders,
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

describe('QueueView', () => {
  let pinia: Pinia

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(page())
    vi.mocked(labsApi.fetchLabs).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountView() {
    return mount(QueueView, { global: { plugins: [pinia] } })
  }

  it('shows a status hint while loading', async () => {
    vi.mocked(ordersApi.fetchOrders).mockReturnValue(
      new Promise<Paginated<Order>>(() => {}),
    )

    const wrapper = mountView()
    await flushPromises()

    const hint = wrapper.get('[role="status"]')
    expect(hint.text()).toContain('Aufträge werden geladen')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('shows a hint for an empty list and resets the filters', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(1)

    await buttonWithText(wrapper, 'Filter zurücksetzen').trigger('click')
    await flushPromises()

    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(2)
  })

  it('shows an error with the API message and reloads on request', async () => {
    vi.mocked(ordersApi.fetchOrders).mockRejectedValue(
      new ApiError(0, 'Der Server ist nicht erreichbar. Läuft das Backend?'),
    )

    const wrapper = mountView()
    await flushPromises()

    const banner = wrapper.get('[role="alert"]')
    expect(banner.text()).toContain('Der Server ist nicht erreichbar.')

    await buttonWithText(wrapper, 'Erneut versuchen').trigger('click')
    await flushPromises()

    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(2)
  })

  it('shows the rows with the display texts from the API', async () => {
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(
      page([
        makeOrder(),
        makeOrder({
          id: 2,
          order_number: 'A-2026-0002',
          status: 'in_production',
          status_display: 'In Fertigung',
          priority: 'express',
          priority_display: 'Express',
        }),
      ]),
    )

    const wrapper = mountView()
    await flushPromises()

    const table = wrapper.get('table')
    expect(table.text()).toContain('A-2026-0001')
    expect(table.text()).toContain('Labor Nordlicht')
    expect(table.text()).toContain('In Fertigung')
    expect(table.text()).toContain('Express')
    expect(wrapper.text()).toContain('2 von 2 Aufträgen')
  })

  it('sorts on a column header click and reverses the direction', async () => {
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(page([makeOrder()]))

    const wrapper = mountView()
    await flushPromises()

    const header = wrapper.findAll('th').find((th) => th.text().includes('Wunschtermin'))
    if (!header) throw new Error('Column "Wunschtermin" is missing')
    expect(header.attributes('aria-sort')).toBe('ascending')

    await header.get('button').trigger('click')
    await flushPromises()

    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenLastCalledWith(
      expect.objectContaining({ ordering: '-requested_date' }),
    )
    expect(header.attributes('aria-sort')).toBe('descending')
  })

  it('reloads when a filter changes', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('#filter-overdue').setValue(true)
    await flushPromises()

    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenLastCalledWith(
      expect.objectContaining({ overdue: true, page: 1 }),
    )
  })

  it('searches only after the delay', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('#filter-search').setValue('krone')
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(1)

    await new Promise((resolve) => setTimeout(resolve, 350))
    await flushPromises()

    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalledTimes(2)
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: 'krone' }),
    )
  })

  it('opens the detail via the row action', async () => {
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(page([makeOrder()]))
    vi.mocked(ordersApi.fetchOrder).mockResolvedValue({
      ...makeOrder(),
      events: [],
    })

    const wrapper = mountView()
    await flushPromises()

    await buttonWithText(wrapper, 'Öffnen').trigger('click')
    await flushPromises()

    expect(vi.mocked(ordersApi.fetchOrder)).toHaveBeenCalledWith('A-2026-0001')
  })

  it('pages via the store page links', async () => {
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue({
      count: 42,
      next: 'http://localhost:8000/api/orders/?page=2',
      previous: null,
      results: [makeOrder()],
    })

    const wrapper = mountView()
    await flushPromises()

    const previous = buttonWithText(wrapper, 'Zurück')
    const next = buttonWithText(wrapper, 'Weiter')
    expect(previous.attributes('disabled')).toBeDefined()
    expect(next.attributes('disabled')).toBeUndefined()

    await next.trigger('click')
    await flushPromises()

    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    )
  })
})
