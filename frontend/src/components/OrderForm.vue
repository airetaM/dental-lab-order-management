<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useOrdersStore } from '@/stores/orders'
import {
  INDICATION_OPTIONS,
  MATERIAL_OPTIONS,
  PRIORITY_OPTIONS,
  PROCESS_OPTIONS,
} from '@/utils/orderOptions'
import type { NewOrder, Priority } from '@/types/orders'

type FieldName =
  | 'lab'
  | 'indication'
  | 'material'
  | 'process'
  | 'dental_aid'
  | 'stl_mouth_situation'
  | 'stl_construction'
  | 'angulation_degrees'
  | 'priority'
  | 'requested_date'
  | 'comment'

const emit = defineEmits<{ close: [] }>()

const store = useOrdersStore()

const lab = ref('')
const indication = ref('')
const material = ref('')
const process = ref('')
const dentalAid = ref('')
const stlMouthSituation = ref('')
const stlConstruction = ref('')
const angulationDegrees = ref('')
const priority = ref<Priority>('normal')
const requestedDate = ref('')
const comment = ref('')

const localErrors = ref<Record<string, string>>({})
const success = ref('')

/** Angulation only becomes relevant once an indication is selected. */
const showAngulation = computed(() => indication.value !== '')

const submitLabel = computed(() =>
  store.createLoading ? 'Auftrag wird angelegt …' : 'Auftrag anlegen',
)

/** Field error text: local validation first, then the API message. */
function fieldError(field: FieldName): string {
  return localErrors.value[field] ?? store.createFieldErrors[field] ?? ''
}

function fieldErrorId(field: FieldName): string {
  return `create-${field.replaceAll('_', '-')}-error`
}

function fieldErrorAttributes(field: FieldName): {
  'aria-invalid': boolean
  'aria-describedby'?: string
} {
  const text = fieldError(field)
  return text === ''
    ? { 'aria-invalid': false }
    : { 'aria-invalid': true, 'aria-describedby': fieldErrorId(field) }
}

onMounted(() => {
  store.resetCreateForm()
  if (store.labs.length === 0) void store.loadLabs()
})

// Without an indication there is no angulation; otherwise an old value would be
// sent invisibly.
watch(indication, (value) => {
  if (value === '') angulationDegrees.value = ''
})

/** Only trivial checks – business rules are checked by the backend and reported at the field. */
function validateInputs(): Record<string, string> {
  const errors: Record<string, string> = {}

  if (lab.value === '') errors.lab = 'Bitte Labor wählen.'
  if (indication.value === '') errors.indication = 'Bitte Indikation wählen.'
  if (material.value === '') errors.material = 'Bitte Material wählen.'
  if (process.value === '') errors.process = 'Bitte Verfahren wählen.'
  if (stlConstruction.value.trim() === '') {
    errors.stl_construction = 'Bitte STL der Konstruktion angeben.'
  }

  if (requestedDate.value === '') {
    errors.requested_date = 'Bitte Wunschtermin angeben.'
  } else {
    const date = new Date(`${requestedDate.value}T00:00:00`)
    if (Number.isNaN(date.getTime())) {
      errors.requested_date = 'Bitte ein gültiges Datum angeben.'
    }
  }

  if (showAngulation.value && angulationDegrees.value.trim() !== '') {
    const degrees = Number(angulationDegrees.value)
    if (!Number.isInteger(degrees) || degrees < 0 || degrees > 28) {
      errors.angulation_degrees = 'Bitte einen Wert zwischen 0 und 28 angeben.'
    }
  }

  return errors
}

function clearInputs(): void {
  lab.value = ''
  indication.value = ''
  material.value = ''
  process.value = ''
  dentalAid.value = ''
  stlMouthSituation.value = ''
  stlConstruction.value = ''
  angulationDegrees.value = ''
  priority.value = 'normal'
  requestedDate.value = ''
  comment.value = ''
}

async function submit(): Promise<void> {
  if (store.createLoading) return

  success.value = ''
  localErrors.value = {}
  store.resetCreateForm()

  const errors = validateInputs()
  if (Object.keys(errors).length > 0) {
    localErrors.value = errors
    return
  }

  const data: NewOrder = {
    lab: Number(lab.value),
    indication: indication.value,
    material: material.value,
    process: process.value,
    stl_mouth_situation: stlMouthSituation.value.trim(),
    stl_construction: stlConstruction.value.trim(),
    dental_aid: dentalAid.value.trim(),
    angulation_degrees:
      showAngulation.value && angulationDegrees.value.trim() !== ''
        ? Number(angulationDegrees.value)
        : null,
    priority: priority.value,
    requested_date: requestedDate.value,
    comment: comment.value.trim(),
  }

  const newOrder = await store.createOrder(data)
  if (newOrder === null) return

  clearInputs()
  success.value = `Auftrag ${newOrder.order_number} wurde angelegt.`
}

function close(): void {
  store.resetCreateForm()
  emit('close')
}
</script>

<template>
  <section
    id="create-panel"
    class="create"
    aria-labelledby="create-title"
  >
    <div class="create-header">
      <h2 id="create-title">
        Auftrag anlegen
      </h2>
      <button
        type="button"
        class="button button--ghost"
        @click="close"
      >
        Schließen
      </button>
    </div>

    <p
      v-if="store.createError"
      class="error-banner"
      role="alert"
    >
      {{ store.createError }}
    </p>

    <p
      v-if="success"
      class="success-banner"
      role="status"
    >
      {{ success }}
    </p>

    <form
      class="form"
      novalidate
      @submit.prevent="submit"
    >
      <p class="hint required-hint">
        Mit
        <span aria-hidden="true">*</span>
        gekennzeichnete Felder sind Pflichtfelder.
      </p>

      <div class="field">
        <label for="create-lab">
          Labor
          <span
            class="required"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="create-lab"
          v-model="lab"
          required
          v-bind="fieldErrorAttributes('lab')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="entry in store.labs"
            :key="entry.id"
            :value="String(entry.id)"
          >
            {{ entry.name }} ({{ entry.customer_number }})
          </option>
        </select>
        <p
          v-if="store.labs.length === 0"
          class="hint"
        >
          Labore werden geladen …
        </p>
        <p
          v-if="fieldError('lab')"
          :id="fieldErrorId('lab')"
          class="field-error"
        >
          {{ fieldError('lab') }}
        </p>
      </div>

      <div class="field">
        <label for="create-indication">
          Indikation
          <span
            class="required"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="create-indication"
          v-model="indication"
          required
          v-bind="fieldErrorAttributes('indication')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="option in INDICATION_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
        <p
          v-if="fieldError('indication')"
          :id="fieldErrorId('indication')"
          class="field-error"
        >
          {{ fieldError('indication') }}
        </p>
      </div>

      <div class="field">
        <label for="create-material">
          Material
          <span
            class="required"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="create-material"
          v-model="material"
          required
          v-bind="fieldErrorAttributes('material')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="option in MATERIAL_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
        <p
          v-if="fieldError('material')"
          :id="fieldErrorId('material')"
          class="field-error"
        >
          {{ fieldError('material') }}
        </p>
      </div>

      <div class="field">
        <label for="create-process">
          Verfahren
          <span
            class="required"
            aria-hidden="true"
          >*</span>
        </label>
        <select
          id="create-process"
          v-model="process"
          required
          v-bind="fieldErrorAttributes('process')"
        >
          <option value="">
            Bitte wählen
          </option>
          <option
            v-for="option in PROCESS_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
        <p
          v-if="fieldError('process')"
          :id="fieldErrorId('process')"
          class="field-error"
        >
          {{ fieldError('process') }}
        </p>
      </div>

      <div class="field">
        <label for="create-dental-aid">Zahnhilfe</label>
        <input
          id="create-dental-aid"
          v-model="dentalAid"
          type="text"
          maxlength="160"
          v-bind="fieldErrorAttributes('dental_aid')"
        >
        <p
          v-if="fieldError('dental_aid')"
          :id="fieldErrorId('dental_aid')"
          class="field-error"
        >
          {{ fieldError('dental_aid') }}
        </p>
      </div>

      <div class="field">
        <label for="create-stl-mouth-situation">STL Mundsituation</label>
        <input
          id="create-stl-mouth-situation"
          v-model="stlMouthSituation"
          type="text"
          maxlength="200"
          v-bind="fieldErrorAttributes('stl_mouth_situation')"
        >
        <p
          v-if="fieldError('stl_mouth_situation')"
          :id="fieldErrorId('stl_mouth_situation')"
          class="field-error"
        >
          {{ fieldError('stl_mouth_situation') }}
        </p>
      </div>

      <div class="field">
        <label for="create-stl-construction">
          STL Konstruktion
          <span
            class="required"
            aria-hidden="true"
          >*</span>
        </label>
        <input
          id="create-stl-construction"
          v-model="stlConstruction"
          type="text"
          maxlength="200"
          required
          v-bind="fieldErrorAttributes('stl_construction')"
        >
        <p
          v-if="fieldError('stl_construction')"
          :id="fieldErrorId('stl_construction')"
          class="field-error"
        >
          {{ fieldError('stl_construction') }}
        </p>
      </div>

      <div
        v-if="showAngulation"
        class="field"
      >
        <label for="create-angulation-degrees">Angulation in Grad</label>
        <input
          id="create-angulation-degrees"
          v-model="angulationDegrees"
          type="number"
          min="0"
          max="28"
          step="1"
          inputmode="numeric"
          v-bind="fieldErrorAttributes('angulation_degrees')"
        >
        <p class="hint">
          Optional, 0 bis 28°. Ob sie zulässig ist, entscheidet die API.
        </p>
        <p
          v-if="fieldError('angulation_degrees')"
          :id="fieldErrorId('angulation_degrees')"
          class="field-error"
        >
          {{ fieldError('angulation_degrees') }}
        </p>
      </div>

      <div class="field">
        <label for="create-priority">Priorität</label>
        <select
          id="create-priority"
          v-model="priority"
          v-bind="fieldErrorAttributes('priority')"
        >
          <option
            v-for="option in PRIORITY_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
        <p
          v-if="fieldError('priority')"
          :id="fieldErrorId('priority')"
          class="field-error"
        >
          {{ fieldError('priority') }}
        </p>
      </div>

      <div class="field">
        <label for="create-requested-date">
          Wunschtermin
          <span
            class="required"
            aria-hidden="true"
          >*</span>
        </label>
        <input
          id="create-requested-date"
          v-model="requestedDate"
          type="date"
          required
          v-bind="fieldErrorAttributes('requested_date')"
        >
        <p
          v-if="fieldError('requested_date')"
          :id="fieldErrorId('requested_date')"
          class="field-error"
        >
          {{ fieldError('requested_date') }}
        </p>
      </div>

      <div class="field field--wide">
        <label for="create-comment">Kommentar</label>
        <textarea
          id="create-comment"
          v-model="comment"
          rows="3"
          maxlength="500"
          v-bind="fieldErrorAttributes('comment')"
        />
        <p
          v-if="fieldError('comment')"
          :id="fieldErrorId('comment')"
          class="field-error"
        >
          {{ fieldError('comment') }}
        </p>
      </div>

      <div class="actions">
        <button
          type="submit"
          class="button"
          :disabled="store.createLoading"
        >
          {{ submitLabel }}
        </button>
        <button
          type="button"
          class="button button--ghost"
          :disabled="store.createLoading"
          @click="close"
        >
          Abbrechen
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.create {
  display: grid;
  gap: var(--space-md);
  width: 100%;
  padding: var(--space-md);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.create-header {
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

.form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: var(--space-md);
}

.field {
  display: grid;
  gap: var(--space-sm);
  align-content: start;
}

.field--wide {
  grid-column: 1 / -1;
}

label {
  font-size: 0.875rem;
  font-weight: 600;
}

.required {
  color: var(--color-error);
}

.required-hint {
  grid-column: 1 / -1;
  margin: 0;
}

select,
input,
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

select[aria-invalid='true'],
input[aria-invalid='true'],
textarea[aria-invalid='true'] {
  border-color: var(--color-error);
}

.field-error {
  margin: 0;
  color: var(--color-error);
  font-size: 0.875rem;
}

.hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

.error-banner,
.success-banner {
  margin: 0;
  padding: var(--space-sm) 0.75rem;
  border-radius: var(--radius-sm);
  font-size: 0.875rem;
}

.error-banner {
  background: var(--color-error-surface);
  color: var(--color-error);
}

.success-banner {
  background: #eef7ee;
  color: #1e6b2f;
}

.actions {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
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

@media (max-width: 480px) {
  .create {
    padding: var(--space-md) var(--space-sm);
  }
}
</style>
