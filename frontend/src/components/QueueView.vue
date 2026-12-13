<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOrdersStore } from '@/stores/orders'
import { formatDate } from '@/utils/date'
import { STATUS_ORDER } from '@/utils/status'
import type { Order, OrderFilter, OrderStatus, Priority } from '@/types/orders'

interface SelectOption {
  value: string
  label: string
}

type SortField = 'order_number' | 'requested_date' | 'status' | 'priority'

const PRIORITY_ORDER: Priority[] = ['normal', 'express']

const store = useOrdersStore()

/** Display texts that the API supplies in the loaded rows. */
const statusLabels = ref<Record<string, string>>({})
const processLabels = ref<Record<string, string>>({})
const priorityLabels = ref<Record<string, string>>({})

const searchTerm = ref(store.filter.search ?? '')
let searchTimer: number | undefined

const labValue = computed(() =>
  store.filter.lab === undefined ? '' : String(store.filter.lab),
)

const hasActiveFilters = computed(
  () =>
    (store.filter.status?.length ?? 0) > 0 ||
    (store.filter.process ?? '') !== '' ||
    store.filter.priority !== undefined ||
    store.filter.lab !== undefined ||
    (store.filter.search ?? '') !== '' ||
    store.filter.overdue === true,
)

const statusOptions = computed<SelectOption[]>(() =>
  optionsFrom(statusLabels.value, STATUS_ORDER),
)

const processOptions = computed<SelectOption[]>(() =>
  optionsFrom(processLabels.value, []),
)

const priorityOptions = computed<SelectOption[]>(() =>
  optionsFrom(priorityLabels.value, PRIORITY_ORDER),
)

// The options come from the API rows so labels are not maintained twice.
// Values seen once are kept even if a filter currently removes them from the list.
watch(
  () => store.orders,
  (rows) => {
    for (const order of rows) {
      statusLabels.value[order.status] = order.status_display
      processLabels.value[order.process] = order.process_display
      priorityLabels.value[order.priority] = order.priority_display
    }
  },
  { immediate: true },
)

onMounted(() => {
  void store.loadOrders()
  void store.loadLabs()
})

onBeforeUnmount(() => {
  clearTimer()
  store.reset()
})

function optionsFrom(labels: Record<string, string>, order: string[]): SelectOption[] {
  return Object.entries(labels)
    .map(([value, label]) => ({ value, label }))
    .sort((left, right) => {
      const leftRank = order.indexOf(left.value)
      const rightRank = order.indexOf(right.value)
      const sortedLeft = leftRank === -1 ? order.length : leftRank
      const sortedRight = rightRank === -1 ? order.length : rightRank
      return sortedLeft === sortedRight
        ? left.label.localeCompare(right.label, 'de')
        : sortedLeft - sortedRight
    })
}

function valueFromEvent(event: Event): string {
  return (event.target as HTMLSelectElement | HTMLInputElement).value
}

/** Filter change: page 1 and reload the list. */
function applyFilter(part: Partial<OrderFilter>): void {
  void store.loadOrders({ ...store.filter, ...part, page: 1 })
}

function isStatusActive(value: string): boolean {
  return (store.filter.status ?? []).includes(value as OrderStatus)
}

function toggleStatus(value: string): void {
  const current = store.filter.status ?? []
  const status = value as OrderStatus
  const next = current.includes(status)
    ? current.filter((entry) => entry !== status)
    : [...current, status]
  applyFilter({ status: next })
}

function onProcessChange(event: Event): void {
  applyFilter({ process: valueFromEvent(event) })
}

function onPriorityChange(event: Event): void {
  const value = valueFromEvent(event)
  applyFilter({ priority: value === '' ? undefined : (value as Priority) })
}

function onLabChange(event: Event): void {
  const value = valueFromEvent(event)
  applyFilter({ lab: value === '' ? undefined : Number(value) })
}

function onOverdueChange(event: Event): void {
  applyFilter({ overdue: (event.target as HTMLInputElement).checked })
}

/** Search with a 300 ms delay so not every keystroke triggers a load. */
function onSearchChange(event: Event): void {
  const value = valueFromEvent(event)
  searchTerm.value = value
  clearTimer()
  searchTimer = window.setTimeout(() => {
    searchTimer = undefined
    applyFilter({ search: value.trim() })
  }, 300)
}

function clearTimer(): void {
  if (searchTimer !== undefined) {
    window.clearTimeout(searchTimer)
    searchTimer = undefined
  }
}

function resetFilters(): void {
  clearTimer()
  searchTerm.value = ''
  void store.loadOrders({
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
  })
}

function retry(): void {
  void store.loadOrders()
}

/** Opens the detail panel for a row. */
function openOrder(order: Order): void {
  void store.loadDetail(order.order_number)
}

function changePage(direction: 1 | -1): void {
  const currentPage = store.filter.page ?? 1
  void store.loadOrders({ ...store.filter, page: Math.max(1, currentPage + direction) })
}

function ariaSort(field: SortField): 'ascending' | 'descending' | 'none' {
  const current = store.filter.ordering ?? ''
  if (current === field) return 'ascending'
  if (current === `-${field}`) return 'descending'
  return 'none'
}

function sortIndicator(field: SortField): string {
  const direction = ariaSort(field)
  if (direction === 'ascending') return '↑'
  if (direction === 'descending') return '↓'
  return '↕'
}

function sortBy(field: SortField): void {
  const next = store.filter.ordering === field ? `-${field}` : field
  applyFilter({ ordering: next })
}
</script>

<template>
  <section
    class="queue"
    aria-labelledby="queue-title"
  >
    <div class="queue-header">
      <h2 id="queue-title">
        Aufträge
      </h2>
    </div>

    <form
      class="filter"
      @submit.prevent
    >
      <fieldset
        v-if="statusOptions.length > 0"
        class="filter-status"
      >
        <legend>Status</legend>
        <div class="chips">
          <label
            v-for="option in statusOptions"
            :key="option.value"
            class="chip"
            :class="{ 'chip--active': isStatusActive(option.value) }"
          >
            <input
              type="checkbox"
              :value="option.value"
              :checked="isStatusActive(option.value)"
              @change="toggleStatus(option.value)"
            >
            <span>{{ option.label }}</span>
          </label>
        </div>
      </fieldset>

      <div class="filter-fields">
        <div class="field">
          <label for="filter-process">Verfahren</label>
          <select
            id="filter-process"
            :value="store.filter.process ?? ''"
            @change="onProcessChange"
          >
            <option value="">
              Alle Verfahren
            </option>
            <option
              v-for="option in processOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </div>

        <div class="field">
          <label for="filter-priority">Priorität</label>
          <select
            id="filter-priority"
            :value="store.filter.priority ?? ''"
            @change="onPriorityChange"
          >
            <option value="">
              Alle Prioritäten
            </option>
            <option
              v-for="option in priorityOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </div>

        <div class="field">
          <label for="filter-lab">Labor</label>
          <select
            id="filter-lab"
            :value="labValue"
            @change="onLabChange"
          >
            <option value="">
              Alle Labore
            </option>
            <option
              v-for="lab in store.labs"
              :key="lab.id"
              :value="String(lab.id)"
            >
              {{ lab.name }} ({{ lab.customer_number }})
            </option>
          </select>
        </div>

        <div class="field">
          <label for="filter-search">Suche</label>
          <input
            id="filter-search"
            type="search"
            :value="searchTerm"
            placeholder="Nummer, Zahnhilfe, Labor …"
            autocomplete="off"
            @input="onSearchChange"
          >
        </div>

        <label
          class="field field--check"
          for="filter-overdue"
        >
          <input
            id="filter-overdue"
            type="checkbox"
            :checked="store.filter.overdue === true"
            @change="onOverdueChange"
          >
          <span>Nur überfällige Aufträge</span>
        </label>
      </div>

      <div
        v-if="hasActiveFilters"
        class="filter-footer"
      >
        <button
          type="button"
          class="button button--ghost"
          @click="resetFilters"
        >
          Filter zurücksetzen
        </button>
      </div>
    </form>

    <div
      v-if="store.error"
      class="error-banner"
      role="alert"
    >
      <p class="error-text">
        {{ store.error }}
      </p>
      <button
        type="button"
        class="button button--ghost"
        :disabled="store.loading"
        @click="retry"
      >
        Erneut versuchen
      </button>
    </div>

    <p
      v-if="store.loading"
      class="loading-hint"
      role="status"
    >
      Aufträge werden geladen …
    </p>

    <div
      v-if="store.isEmpty"
      class="empty"
    >
      <p class="empty-title">
        Keine Aufträge für diese Filter.
      </p>
      <p class="hint">
        Prüfen Sie Suche und Filter oder setzen Sie sie zurück.
      </p>
      <button
        type="button"
        class="button"
        @click="resetFilters"
      >
        Filter zurücksetzen
      </button>
    </div>

    <template v-if="store.hasOrders">
      <div
        class="table-wrapper"
        :aria-busy="store.loading"
      >
        <table class="table">
          <caption class="sr-only">
            Aufträge der Queue
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                :aria-sort="ariaSort('order_number')"
              >
                <button
                  type="button"
                  class="sort-button"
                  @click="sortBy('order_number')"
                >
                  Auftragsnummer
                  <span aria-hidden="true">{{ sortIndicator('order_number') }}</span>
                </button>
              </th>
              <th scope="col">
                Labor
              </th>
              <th scope="col">
                Verfahren
              </th>
              <th
                scope="col"
                :aria-sort="ariaSort('priority')"
              >
                <button
                  type="button"
                  class="sort-button"
                  @click="sortBy('priority')"
                >
                  Priorität
                  <span aria-hidden="true">{{ sortIndicator('priority') }}</span>
                </button>
              </th>
              <th
                scope="col"
                :aria-sort="ariaSort('requested_date')"
              >
                <button
                  type="button"
                  class="sort-button"
                  @click="sortBy('requested_date')"
                >
                  Wunschtermin
                  <span aria-hidden="true">{{ sortIndicator('requested_date') }}</span>
                </button>
              </th>
              <th
                scope="col"
                :aria-sort="ariaSort('status')"
              >
                <button
                  type="button"
                  class="sort-button"
                  @click="sortBy('status')"
                >
                  Status
                  <span aria-hidden="true">{{ sortIndicator('status') }}</span>
                </button>
              </th>
              <th
                scope="col"
                class="action-column"
              >
                Aktion
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="order in store.orders"
              :key="order.order_number"
              :class="{ 'row--active': store.detailNumber === order.order_number }"
            >
              <td class="order-number">
                {{ order.order_number }}
              </td>
              <td>{{ order.lab.name }}</td>
              <td>{{ order.process_display }}</td>
              <td>
                <span
                  class="badge"
                  :class="{ 'badge--express': order.priority === 'express' }"
                >
                  {{ order.priority_display }}
                </span>
              </td>
              <td>{{ formatDate(order.requested_date) }}</td>
              <td>
                <span
                  class="badge badge--status"
                  :data-status="order.status"
                >
                  {{ order.status_display }}
                </span>
              </td>
              <td class="action-column">
                <button
                  type="button"
                  class="button button--ghost row-button"
                  :aria-label="`Auftrag ${order.order_number} öffnen`"
                  @click="openOrder(order)"
                >
                  Öffnen
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="scroll-hint">
        Die Tabelle lässt sich seitlich scrollen.
      </p>

      <footer class="pagination">
        <p class="hit-count">
          {{ store.orders.length }} von {{ store.total }} Aufträgen
        </p>
        <div class="page-buttons">
          <button
            type="button"
            class="button button--ghost"
            :disabled="store.previousPage === null || store.loading"
            @click="changePage(-1)"
          >
            Zurück
          </button>
          <button
            type="button"
            class="button button--ghost"
            :disabled="store.nextPage === null || store.loading"
            @click="changePage(1)"
          >
            Weiter
          </button>
        </div>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.queue {
  display: grid;
  gap: var(--space-md);
  width: 100%;
}

.queue-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-sm);
}

h2 {
  margin: 0;
  font-size: 1.35rem;
}

.hit-count {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.filter {
  display: grid;
  gap: var(--space-md);
  padding: var(--space-md);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.filter-status {
  margin: 0;
  padding: 0;
  border: 0;
}

.filter-status legend {
  margin-bottom: var(--space-sm);
  padding: 0;
  font-size: 0.875rem;
  font-weight: 600;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  font-size: 0.875rem;
  cursor: pointer;
}

.chip--active {
  border-color: var(--color-accent);
  font-weight: 600;
}

.filter-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: var(--space-md);
  align-items: end;
}

.field {
  display: grid;
  gap: var(--space-sm);
}

.field > label,
.field--check > span {
  font-size: 0.875rem;
  font-weight: 600;
}

select,
input[type='search'] {
  width: 100%;
  padding: var(--space-sm) 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
}

.field--check {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  font-size: 0.875rem;
}

.filter-footer {
  display: flex;
  justify-content: flex-end;
}

.error-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  padding: var(--space-sm) 0.75rem;
  border-radius: var(--radius-sm);
  background: var(--color-error-surface);
  color: var(--color-error);
}

.error-text {
  margin: 0;
  font-size: 0.875rem;
}

.loading-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.empty {
  padding: var(--space-lg);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  text-align: center;
}

.empty-title {
  margin: 0 0 var(--space-sm);
  font-weight: 600;
}

.hint {
  margin: 0 0 var(--space-md);
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.table-wrapper {
  overflow-x: auto;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.table-wrapper[aria-busy='true'] {
  opacity: 0.6;
}

.table {
  width: 100%;
  min-width: 46rem;
  border-collapse: collapse;
  font-size: 0.9375rem;
}

.table th,
.table td {
  padding: var(--space-sm) 0.75rem;
  text-align: left;
  border-bottom: 1px solid var(--color-border);
}

.table thead th {
  background: var(--color-background);
  color: var(--color-text-muted);
  font-size: 0.8125rem;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
}

.table tbody tr:last-child td {
  border-bottom: 0;
}

.row--active td {
  background: var(--color-background);
}

.action-column {
  width: 1%;
  white-space: nowrap;
  text-align: right;
}

.row-button {
  padding: 0.25rem 0.625rem;
  font-size: 0.875rem;
}

.sort-button {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
}

.order-number {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
}

.badge {
  display: inline-block;
  padding: 0.125rem 0.5rem;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  font-size: 0.8125rem;
  white-space: nowrap;
}

.badge--express {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-surface);
  font-weight: 600;
}

.scroll-hint {
  display: none;
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

.pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
}

.page-buttons {
  display: flex;
  gap: var(--space-sm);
}

.button {
  padding: var(--space-sm) var(--space-md);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: var(--color-accent);
  color: var(--color-surface);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.button--ghost {
  background: var(--color-surface);
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

@media (max-width: 720px) {
  .scroll-hint {
    display: block;
  }
}
</style>
