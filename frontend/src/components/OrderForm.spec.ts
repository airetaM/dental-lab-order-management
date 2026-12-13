import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import OrderForm from './OrderForm.vue'
import { ApiError } from '@/api/client'
import type { Metrics, Order, OrderDetail, Paginated } from '@/types/orders'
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
    stl_construction: 'konstruktion.stl',
    dental_aid: 'Krone 16',
    angulation_degrees: null,
    priority: 'normal',
    priority_display: 'Normal',
    requested_date: '2026-12-20',
    status: 'received',
    status_display: 'Eingegangen',
    comment: '',
    created_at: '2026-12-10T09:00:00',
    updated_at: '2026-12-10T09:00:00',
    completed_at: null,
    ...part,
  }
}

function makeDetail(part: Partial<OrderDetail> = {}): OrderDetail {
  return { ...makeOrder(), events: [], ...part }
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

describe('OrderForm', () => {
  let pinia: Pinia

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue(emptyPage())
    vi.mocked(ordersApi.createOrder).mockResolvedValue(makeDetail())
    vi.mocked(metricsApi.fetchMetrics).mockResolvedValue(makeMetrics())
    vi.mocked(labsApi.fetchLabs).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 1,
          name: 'Labor Nordlicht',
          customer_number: 'L-1001',
          city: 'Kiel',
          contact_person: '',
          active: true,
        },
      ],
    })
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountView() {
    return mount(OrderForm, { global: { plugins: [pinia] } })
  }

  async function fillForm(wrapper: ReturnType<typeof mountView>): Promise<void> {
    await flushPromises()
    await wrapper.get('#create-lab').setValue('1')
    await wrapper.get('#create-indication').setValue('crown')
    await wrapper.get('#create-material').setValue('zirconia_ml')
    await wrapper.get('#create-process').setValue('milling')
    await wrapper.get('#create-stl-construction').setValue('konstruktion.stl')
    await wrapper.get('#create-requested-date').setValue('2026-12-20')
  }

  it('reports missing required fields locally without asking the API', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('form').trigger('submit')

    expect(vi.mocked(ordersApi.createOrder)).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Bitte Labor wählen.')
    expect(wrapper.text()).toContain('Bitte STL der Konstruktion angeben.')
    expect(wrapper.text()).toContain('Bitte Wunschtermin angeben.')

    const lab = wrapper.get('#create-lab')
    expect(lab.attributes('aria-invalid')).toBe('true')
    expect(lab.attributes('aria-describedby')).toBe('create-lab-error')
  })

  it('shows API field errors at the affected field', async () => {
    vi.mocked(ordersApi.createOrder).mockRejectedValue(
      new ApiError(400, 'Bitte Eingaben prüfen.', {
        process: 'Zirkon ML wird nicht im Verfahren SLM gefertigt.',
      }),
    )

    const wrapper = mountView()
    await fillForm(wrapper)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const field = wrapper.get('#create-process')
    expect(field.attributes('aria-invalid')).toBe('true')
    expect(field.attributes('aria-describedby')).toBe('create-process-error')
    expect(wrapper.get('#create-process-error').text()).toBe(
      'Zirkon ML wird nicht im Verfahren SLM gefertigt.',
    )
    expect(wrapper.get('[role="alert"]').text()).toContain('Bitte Eingaben prüfen.')
    // The form stays filled so the error can be corrected.
    expect(wrapper.get<HTMLInputElement>('#create-stl-construction').element.value).toBe(
      'konstruktion.stl',
    )
  })

  it('resets after successful creation and shows the order number', async () => {
    const wrapper = mountView()
    await fillForm(wrapper)
    await wrapper.get('#create-comment').setValue('Bitte eilig.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(vi.mocked(ordersApi.createOrder)).toHaveBeenCalledWith({
      lab: 1,
      indication: 'crown',
      material: 'zirconia_ml',
      process: 'milling',
      stl_mouth_situation: '',
      stl_construction: 'konstruktion.stl',
      dental_aid: '',
      angulation_degrees: null,
      priority: 'normal',
      requested_date: '2026-12-20',
      comment: 'Bitte eilig.',
    })

    const status = wrapper.get('[role="status"]')
    expect(status.text()).toBe('Auftrag AU-2026-0001 wurde angelegt.')
    expect(wrapper.get<HTMLInputElement>('#create-lab').element.value).toBe('')
    expect(wrapper.get<HTMLInputElement>('#create-stl-construction').element.value).toBe('')
    // The queue is reloaded after creation.
    expect(vi.mocked(ordersApi.fetchOrders)).toHaveBeenCalled()
  })

  it('shows angulation only after an indication is selected', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('#create-angulation-degrees').exists()).toBe(false)

    await wrapper.get('#create-indication').setValue('bar')
    expect(wrapper.find('#create-angulation-degrees').exists()).toBe(true)

    await wrapper.get('#create-indication').setValue('')
    expect(wrapper.find('#create-angulation-degrees').exists()).toBe(false)
  })

  it('emits cancel to the parent view', async () => {
    const wrapper = mountView()
    await flushPromises()

    await buttonWithText(wrapper, 'Abbrechen').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
