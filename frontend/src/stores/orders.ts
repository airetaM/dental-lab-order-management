import { computed, reactive, ref } from 'vue'
import { defineStore } from 'pinia'
import * as api from '@/api/orders'
import { toErrorDisplay } from '@/api/client'
import { fetchMetrics } from '@/api/metrics'
import { fetchLabs } from '@/api/labs'
import type {
  Metrics,
  NewOrder,
  Order,
  OrderDetail,
  OrderFilter,
  OrderStatus,
} from '@/types/orders'
import type { Lab } from '@/types/lab'

function emptyFilter(): OrderFilter {
  return {
    status: [],
    process: '',
    material: '',
    indication: '',
    priority: undefined,
    lab: undefined,
    search: '',
    overdue: false,
    ordering: 'requested_date',
    page: 1,
  }
}

/**
 * Orders: list with filters and pagination, detail, creation and status changes.
 * Metrics and labs are also loaded here so views do not need direct API access.
 */
export const useOrdersStore = defineStore('orders', () => {
  const orders = ref<Order[]>([])
  const total = ref(0)
  const nextPage = ref<string | null>(null)
  const previousPage = ref<string | null>(null)
  const selected = ref<OrderDetail | null>(null)
  const detailNumber = ref<string | null>(null)
  const metrics = ref<Metrics | null>(null)
  const labs = ref<Lab[]>([])

  const filter = reactive<OrderFilter>(emptyFilter())

  const loading = ref(false)
  const error = ref('')
  const fieldErrors = ref<Record<string, string>>({})

  // The create form has its own state so its errors do not appear in the
  // queue's error banner and the submit does not lock the list.
  const createLoading = ref(false)
  const createError = ref('')
  const createFieldErrors = ref<Record<string, string>>({})

  // The detail has its own state so an error during a status change does not
  // end up in the list's error banner.
  const detailLoading = ref(false)
  const detailError = ref('')
  const detailFieldErrors = ref<Record<string, string>>({})
  const changingStatus = ref(false)

  const hasOrders = computed(() => orders.value.length > 0)
  const isEmpty = computed(
    () => !loading.value && error.value === '' && orders.value.length === 0,
  )

  function applyError(e: unknown): void {
    const display = toErrorDisplay(e)
    error.value = display.message
    fieldErrors.value = display.fields
  }

  /**
   * Loads the queue. With `newFilter` the current filters are fully replaced;
   * without an argument the stored filters apply.
   */
  async function loadOrders(newFilter?: OrderFilter): Promise<void> {
    if (newFilter !== undefined) {
      Object.assign(filter, emptyFilter(), newFilter)
    }
    loading.value = true
    error.value = ''
    fieldErrors.value = {}
    try {
      const response = await api.fetchOrders({ ...filter })
      orders.value = response.results
      total.value = response.count
      nextPage.value = response.next
      previousPage.value = response.previous
    } catch (e: unknown) {
      orders.value = []
      total.value = 0
      nextPage.value = null
      previousPage.value = null
      applyError(e)
    } finally {
      loading.value = false
    }
  }

  /**
   * Loads an order with its event history and opens the detail.
   * `detailNumber` remains set even on an error so the view can offer a retry.
   */
  async function loadDetail(orderNumber: string): Promise<void> {
    detailNumber.value = orderNumber
    // Do not leave old header data visible when switching to another order.
    if (selected.value?.order_number !== orderNumber) selected.value = null
    detailLoading.value = true
    detailError.value = ''
    detailFieldErrors.value = {}
    try {
      const order = await api.fetchOrder(orderNumber)
      if (detailNumber.value === orderNumber) selected.value = order
    } catch (e: unknown) {
      if (detailNumber.value !== orderNumber) return
      selected.value = null
      const display = toErrorDisplay(e)
      detailError.value = display.message
      detailFieldErrors.value = display.fields
    } finally {
      if (detailNumber.value === orderNumber) detailLoading.value = false
    }
  }

  /** Closes the detail and discards its errors. */
  function closeDetail(): void {
    detailNumber.value = null
    selected.value = null
    detailLoading.value = false
    detailError.value = ''
    detailFieldErrors.value = {}
    changingStatus.value = false
  }

  /** Discards messages of the create form, e.g. when opening or closing it. */
  function resetCreateForm(): void {
    createError.value = ''
    createFieldErrors.value = {}
  }

  /**
   * Creates an order. Returns the new order or `null` on errors.
   * Errors land in the create state, not in the queue's error banner.
   */
  async function createOrder(data: NewOrder): Promise<OrderDetail | null> {
    createLoading.value = true
    createError.value = ''
    createFieldErrors.value = {}
    try {
      const order = await api.createOrder(data)
      // The list and metrics show the new order without opening the detail.
      await Promise.all([loadOrders(), loadMetrics()])
      return order
    } catch (e: unknown) {
      const display = toErrorDisplay(e)
      createError.value = display.message
      createFieldErrors.value = display.fields
      return null
    } finally {
      createLoading.value = false
    }
  }

  /**
   * Changes the status via the API. The backend checks whether the transition
   * is valid; only the response is applied here. Returns `true` on success.
   */
  async function changeStatus(
    orderNumber: string,
    status: OrderStatus,
    comment = '',
  ): Promise<boolean> {
    changingStatus.value = true
    detailError.value = ''
    detailFieldErrors.value = {}
    try {
      const updated = await api.changeStatus(orderNumber, status, comment)
      if (detailNumber.value === orderNumber) selected.value = updated
      // List and detail show the same state after the change.
      await Promise.all([loadOrders(), loadMetrics()])
      return true
    } catch (e: unknown) {
      if (detailNumber.value === orderNumber) {
        const display = toErrorDisplay(e)
        detailError.value = display.message
        detailFieldErrors.value = display.fields
      }
      return false
    } finally {
      changingStatus.value = false
    }
  }

  async function loadMetrics(): Promise<void> {
    try {
      metrics.value = await fetchMetrics()
    } catch (e: unknown) {
      applyError(e)
    }
  }

  async function loadLabs(): Promise<void> {
    try {
      const response = await fetchLabs()
      labs.value = response.results
    } catch (e: unknown) {
      applyError(e)
    }
  }

  function reset(): void {
    orders.value = []
    total.value = 0
    nextPage.value = null
    previousPage.value = null
    selected.value = null
    detailNumber.value = null
    metrics.value = null
    labs.value = []
    Object.assign(filter, emptyFilter())
    loading.value = false
    error.value = ''
    fieldErrors.value = {}
    createLoading.value = false
    createError.value = ''
    createFieldErrors.value = {}
    detailLoading.value = false
    detailError.value = ''
    detailFieldErrors.value = {}
    changingStatus.value = false
  }

  return {
    orders,
    total,
    nextPage,
    previousPage,
    selected,
    detailNumber,
    metrics,
    labs,
    filter,
    loading,
    error,
    fieldErrors,
    createLoading,
    createError,
    createFieldErrors,
    detailLoading,
    detailError,
    detailFieldErrors,
    changingStatus,
    hasOrders,
    isEmpty,
    loadOrders,
    loadDetail,
    closeDetail,
    createOrder,
    resetCreateForm,
    changeStatus,
    loadMetrics,
    loadLabs,
    reset,
  }
})
