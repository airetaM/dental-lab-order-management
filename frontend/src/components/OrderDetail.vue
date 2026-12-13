<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useOrdersStore } from '@/stores/orders'
import { formatDate, formatDateTime } from '@/utils/date'
import { STATUS_ORDER } from '@/utils/status'
import type { OrderStatus, StatusEvent } from '@/types/orders'

type FieldName = 'status' | 'comment'

const store = useOrdersStore()

const order = computed(() => store.selected)

const targetStatus = ref<OrderStatus | ''>('')
const comment = ref('')
const localErrors = ref<Record<string, string>>({})
const success = ref('')

/**
 * Status display texts come from the API: from the current detail response,
 * its event history and the queue rows. This way the frontend does not maintain
 * a second label list.
 */
const statusLabels = ref<Record<string, string>>({})

function rememberLabel(status: OrderStatus, label: string): void {
  if (label !== '') statusLabels.value[status] = label
}

watch(
  () => store.orders,
  (rows) => {
    for (const row of rows) rememberLabel(row.status, row.status_display)
  },
  { immediate: true },
)

watch(
  () => store.selected,
  (detail) => {
    if (!detail) return
    rememberLabel(detail.status, detail.status_display)
    for (const event of detail.events) {
      rememberLabel(event.to_status, event.to_status_display)
      if (event.from_status !== '') {
        rememberLabel(event.from_status, event.from_status_display)
      }
    }
  },
  { immediate: true },
)

// When switching to another order the form starts empty.
watch(
  () => store.detailNumber,
  () => {
    targetStatus.value = ''
    comment.value = ''
    localErrors.value = {}
    success.value = ''
  },
)

/**
 * All statuses except the current one. Which transitions are actually allowed
 * is decided by the backend – there is no transition table here.
 */
const targetOptions = computed(() =>
  STATUS_ORDER.filter((status) => status !== order.value?.status).map((status) => ({
    value: status,
    label: statusLabels.value[status] ?? status,
  })),
)

const hasFieldErrors = computed(() => Object.keys(store.detailFieldErrors).length > 0)

const angulation = computed(() => {
  const value = order.value?.angulation_degrees
  return value === null || value === undefined ? '–' : `${value}°`
})

function fieldError(field: FieldName): string {
  return localErrors.value[field] ?? store.detailFieldErrors[field] ?? ''
}

function fieldErrorId(field: FieldName): string {
  return `detail-${field}-error`
}

function orDash(value: string): string {
  const trimmed = value.trim()
  return trimmed === '' ? '–' : trimmed
}

function eventTitle(event: StatusEvent): string {
  return event.from_status_display === ''
    ? event.to_status_display
    : `${event.from_status_display} → ${event.to_status_display}`
}

function retry(): void {
  if (store.detailNumber === null) return
  void store.loadDetail(store.detailNumber)
}

async function submit(): Promise<void> {
  const current = order.value
  if (!current) return

  success.value = ''
  localErrors.value = {}
  if (targetStatus.value === '') {
    localErrors.value = { status: 'Bitte Zielstatus wählen.' }
    return
  }

  const ok = await store.changeStatus(
    current.order_number,
    targetStatus.value,
    comment.value.trim(),
  )

  if (ok) {
    success.value = 'Status gewechselt.'
    targetStatus.value = ''
    comment.value = ''
  }
}
</script>

<template>
  <section
    class="detail"
    aria-labelledby="detail-title"
  >
    <div class="detail-header">
      <h2 id="detail-title">
        Auftrag {{ store.detailNumber }}
      </h2>
      <button
        type="button"
        class="button button--ghost"
        @click="store.closeDetail()"
      >
        Schließen
      </button>
    </div>

    <p
      v-if="store.detailLoading && !order"
      class="state"
      role="status"
    >
      Auftrag wird geladen …
    </p>

    <div
      v-else-if="store.detailError && !order"
      class="state state--error"
      role="alert"
    >
      <p class="state-text">
        {{ store.detailError }}
      </p>
      <button
        type="button"
        class="button button--ghost"
        :disabled="store.detailLoading"
        @click="retry"
      >
        Erneut versuchen
      </button>
    </div>

    <template v-else-if="order">
      <section
        class="section"
        aria-labelledby="detail-header-title"
      >
        <h3 id="detail-header-title">
          Kopfdaten
        </h3>
        <dl class="data">
          <div>
            <dt>Labor</dt>
            <dd>
              {{ order.lab.name }}
              <span class="muted">({{ order.lab.customer_number }})</span>
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span
                class="badge"
                :data-status="order.status"
              >
                {{ order.status_display }}
              </span>
            </dd>
          </div>
          <div>
            <dt>Priorität</dt>
            <dd>
              <span
                class="badge"
                :class="{ 'badge--express': order.priority === 'express' }"
              >
                {{ order.priority_display }}
              </span>
            </dd>
          </div>
          <div>
            <dt>Wunschtermin</dt>
            <dd>{{ formatDate(order.requested_date) }}</dd>
          </div>
          <div>
            <dt>Indikation</dt>
            <dd>{{ order.indication_display }}</dd>
          </div>
          <div>
            <dt>Material</dt>
            <dd>{{ order.material_display }}</dd>
          </div>
          <div>
            <dt>Verfahren</dt>
            <dd>{{ order.process_display }}</dd>
          </div>
          <div>
            <dt>Zahnhilfe</dt>
            <dd>{{ orDash(order.dental_aid) }}</dd>
          </div>
          <div>
            <dt>STL Mundsituation</dt>
            <dd>{{ orDash(order.stl_mouth_situation) }}</dd>
          </div>
          <div>
            <dt>STL Konstruktion</dt>
            <dd>{{ orDash(order.stl_construction) }}</dd>
          </div>
          <div>
            <dt>Angulation</dt>
            <dd>{{ angulation }}</dd>
          </div>
          <div class="data--wide">
            <dt>Kommentar</dt>
            <dd>{{ orDash(order.comment) }}</dd>
          </div>
          <div>
            <dt>Angelegt</dt>
            <dd>{{ formatDateTime(order.created_at) }}</dd>
          </div>
          <div>
            <dt>Geändert</dt>
            <dd>{{ formatDateTime(order.updated_at) }}</dd>
          </div>
          <div v-if="order.completed_at">
            <dt>Abgeschlossen</dt>
            <dd>{{ formatDateTime(order.completed_at) }}</dd>
          </div>
        </dl>
      </section>

      <section
        class="section"
        aria-labelledby="detail-timeline-title"
      >
        <h3 id="detail-timeline-title">
          Ereignisverlauf
        </h3>
        <p
          v-if="order.events.length === 0"
          class="muted"
        >
          Noch keine Ereignisse.
        </p>
        <ol
          v-else
          class="timeline"
        >
          <li
            v-for="event in order.events"
            :key="event.id"
            class="timeline-entry"
          >
            <p class="timeline-title">
              {{ eventTitle(event) }}
            </p>
            <p class="timeline-time">
              {{ formatDateTime(event.created_at) }}
            </p>
            <p
              v-if="event.comment"
              class="timeline-comment"
            >
              {{ event.comment }}
            </p>
          </li>
        </ol>
      </section>

      <section
        class="section"
        aria-labelledby="detail-status-title"
      >
        <h3 id="detail-status-title">
          Status wechseln
        </h3>

        <p
          v-if="store.detailError && !hasFieldErrors"
          class="error-banner"
          role="alert"
        >
          {{ store.detailError }}
        </p>

        <p
          v-if="success"
          class="success"
          role="status"
        >
          {{ success }}
        </p>

        <form
          class="status-form"
          novalidate
          @submit.prevent="submit"
        >
          <div class="field">
            <label for="detail-target-status">Neuer Status</label>
            <select
              id="detail-target-status"
              v-model="targetStatus"
              :aria-invalid="fieldError('status') !== ''"
              :aria-describedby="fieldError('status') !== '' ? fieldErrorId('status') : undefined"
            >
              <option value="">
                Bitte wählen …
              </option>
              <option
                v-for="option in targetOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
            <p
              v-if="fieldError('status')"
              :id="fieldErrorId('status')"
              class="field-error"
            >
              {{ fieldError('status') }}
            </p>
          </div>

          <div class="field">
            <label for="detail-comment">Kommentar</label>
            <textarea
              id="detail-comment"
              v-model="comment"
              rows="3"
              :aria-invalid="fieldError('comment') !== ''"
              :aria-describedby="
                fieldError('comment') !== '' ? fieldErrorId('comment') : undefined
              "
            />
            <p
              v-if="fieldError('comment')"
              :id="fieldErrorId('comment')"
              class="field-error"
            >
              {{ fieldError('comment') }}
            </p>
          </div>

          <button
            type="submit"
            class="button"
            :disabled="store.changingStatus"
          >
            {{ store.changingStatus ? 'Wird gespeichert …' : 'Status wechseln' }}
          </button>
        </form>

        <p class="hint">
          Ob ein Wechsel erlaubt ist, entscheidet der Server.
        </p>
      </section>
    </template>
  </section>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--space-md);
  width: 100%;
  padding: var(--space-md);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.detail-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-sm);
}

h2 {
  margin: 0;
  font-size: 1.35rem;
  font-variant-numeric: tabular-nums;
}

h3 {
  margin: 0 0 var(--space-sm);
  font-size: 1rem;
}

.state {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.state--error {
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

.state-text {
  margin: 0;
}

.section {
  padding-top: var(--space-md);
  border-top: 1px solid var(--color-border);
}

.data {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: var(--space-sm) var(--space-md);
  margin: 0;
}

.data > div {
  display: grid;
  gap: 0.125rem;
}

.data dt {
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

.data dd {
  margin: 0;
}

.data--wide {
  grid-column: 1 / -1;
}

.muted {
  color: var(--color-text-muted);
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

.timeline {
  display: grid;
  gap: var(--space-sm);
  margin: 0;
  padding: 0;
  list-style: none;
}

.timeline-entry {
  padding: var(--space-sm) 0.75rem;
  border-left: 3px solid var(--color-accent);
  background: var(--color-background);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.timeline-title {
  margin: 0;
  font-weight: 600;
}

.timeline-time {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

.timeline-comment {
  margin: var(--space-sm) 0 0;
  font-size: 0.875rem;
}

.error-banner {
  margin: 0 0 var(--space-md);
  padding: var(--space-sm) 0.75rem;
  border-radius: var(--radius-sm);
  background: var(--color-error-surface);
  color: var(--color-error);
  font-size: 0.875rem;
}

.success {
  margin: 0 0 var(--space-md);
  font-size: 0.875rem;
  font-weight: 600;
}

.status-form {
  display: grid;
  gap: var(--space-md);
}

.field {
  display: grid;
  gap: var(--space-sm);
}

.field > label {
  font-size: 0.875rem;
  font-weight: 600;
}

select,
textarea {
  width: 100%;
  padding: var(--space-sm) 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
}

textarea {
  resize: vertical;
}

.field-error {
  margin: 0;
  color: var(--color-error);
  font-size: 0.8125rem;
}

.hint {
  margin: var(--space-sm) 0 0;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

.button {
  justify-self: start;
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
</style>
