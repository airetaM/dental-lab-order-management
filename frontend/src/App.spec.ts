import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import App from './App.vue'
import { useSessionStore } from './stores/session'
import { useOrdersStore } from './stores/orders'
import type { OrderDetail } from './types/orders'
import * as authApi from './api/auth'
import * as ordersApi from './api/orders'
import * as labsApi from './api/labs'

vi.mock('@/api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}))

vi.mock('@/api/orders', () => ({
  fetchOrders: vi.fn(),
  fetchOrder: vi.fn(),
  createOrder: vi.fn(),
  changeStatus: vi.fn(),
}))

vi.mock('@/api/labs', () => ({
  fetchLabs: vi.fn(),
}))

function makeDetail(): OrderDetail {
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
    created_at: '2026-12-10T09:00:00',
    updated_at: '2026-12-10T09:00:00',
    completed_at: null,
    events: [],
  }
}

describe('App', () => {
  let pinia: Pinia

  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(ordersApi.fetchOrders).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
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
    return mount(App, { global: { plugins: [pinia] } })
  }

  it('shows the login view without a session', () => {
    const wrapper = mountView()

    expect(wrapper.text()).toContain('Dental Lab Order Management')
    expect(wrapper.text()).toContain('Demo-Zugang verwenden')
    expect(wrapper.find('#login-username').exists()).toBe(true)
    expect(wrapper.get('.toggle button').attributes('aria-pressed')).toBe('true')
  })

  it('shows the queue instead of the form with a session', async () => {
    const session = useSessionStore()
    session.token = 'test-token'
    session.user = { id: 1, username: 'demo' }

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Angemeldet als')
    expect(wrapper.text()).toContain('demo')
    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')
    expect(wrapper.find('#login-username').exists()).toBe(false)
  })

  it('shows the detail panel next to the queue and closes it again', async () => {
    const session = useSessionStore()
    session.token = 'test-token'
    session.user = { id: 1, username: 'demo' }

    const orders = useOrdersStore()
    orders.detailNumber = 'A-2026-0001'
    orders.selected = makeDetail()

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Auftrag A-2026-0001')
    expect(wrapper.text()).toContain('Kopfdaten')
    // The queue remains visible with its filters.
    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')

    const close = wrapper.findAll('button').find((button) => button.text() === 'Schließen')
    if (!close) throw new Error('Close button is missing')
    await close.trigger('click')

    expect(orders.detailNumber).toBeNull()
    expect(wrapper.text()).not.toContain('Kopfdaten')
    expect(wrapper.text()).toContain('Keine Aufträge für diese Filter.')
  })

  it('opens the create form from the header and closes it again', async () => {
    const session = useSessionStore()
    session.token = 'test-token'
    session.user = { id: 1, username: 'demo' }

    const wrapper = mountView()
    await flushPromises()

    const button = wrapper.get('button[aria-controls="create-panel"]')
    expect(button.text()).toBe('Auftrag anlegen')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('#create-panel').exists()).toBe(false)

    await button.trigger('click')
    await flushPromises()

    expect(wrapper.find('#create-panel').exists()).toBe(true)
    expect(wrapper.get('button[aria-controls="create-panel"]').attributes('aria-expanded')).toBe(
      'true',
    )

    const cancel = wrapper.findAll('button').find((candidate) => candidate.text() === 'Abbrechen')
    if (!cancel) throw new Error('Cancel button is missing')
    await cancel.trigger('click')

    expect(wrapper.find('#create-panel').exists()).toBe(false)
  })

  it('never shows form and detail at the same time', async () => {
    const session = useSessionStore()
    session.token = 'test-token'
    session.user = { id: 1, username: 'demo' }

    const orders = useOrdersStore()
    orders.detailNumber = 'A-2026-0001'
    orders.selected = makeDetail()

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Kopfdaten')

    await wrapper.get('button[aria-controls="create-panel"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('#create-panel').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Kopfdaten')

    // If the queue opens a detail, the form gives way.
    orders.detailNumber = 'A-2026-0001'
    orders.selected = makeDetail()
    await flushPromises()

    expect(wrapper.find('#create-panel').exists()).toBe(false)
    expect(wrapper.text()).toContain('Kopfdaten')
  })

  it('logs out and shows the login view again', async () => {
    vi.mocked(authApi.logout).mockResolvedValue(undefined)
    const session = useSessionStore()
    session.token = 'test-token'
    session.user = { id: 1, username: 'demo' }

    const wrapper = mountView()
    const logout = wrapper.findAll('button').find((button) => button.text() === 'Abmelden')
    if (!logout) throw new Error('Logout button is missing')

    await logout.trigger('click')
    await flushPromises()

    expect(session.isAuthenticated).toBe(false)
    expect(wrapper.text()).toContain('Demo-Zugang verwenden')
  })
})
