<script setup lang="ts">
import { computed, ref } from 'vue'
import { DEMO_CREDENTIALS } from '@/config'
import { useSessionStore } from '@/stores/session'
import type { Credentials } from '@/types/auth'

type Mode = 'login' | 'register'
type FieldName = 'username' | 'password' | 'password_confirmation'

const session = useSessionStore()

const mode = ref<Mode>('login')
const username = ref('')
const password = ref('')
const passwordConfirmation = ref('')
const localErrors = ref<Record<string, string>>({})

const isRegisterMode = computed(() => mode.value === 'register')

const heading = computed(() => (isRegisterMode.value ? 'Registrieren' : 'Anmelden'))

const submitLabel = computed(() => {
  if (session.loading) {
    return isRegisterMode.value ? 'Wird registriert …' : 'Wird angemeldet …'
  }
  return isRegisterMode.value ? 'Konto anlegen' : 'Jetzt anmelden'
})

/** Field error text: local validation first, then the API message. */
function fieldError(field: FieldName): string {
  return localErrors.value[field] ?? session.fieldErrors[field] ?? ''
}

function fieldErrorId(field: FieldName): string {
  return `login-${field.replaceAll('_', '-')}-error`
}

function setMode(next: Mode): void {
  if (next === mode.value) return
  mode.value = next
  localErrors.value = {}
  session.error = ''
  session.fieldErrors = {}
  password.value = ''
  passwordConfirmation.value = ''
}

/** Only trivial checks – password strength and names are checked by the API. */
function validateInputs(): Record<string, string> {
  const errors: Record<string, string> = {}
  if (username.value.trim() === '') {
    errors.username = 'Bitte Benutzername eingeben.'
  }
  if (password.value === '') {
    errors.password = 'Bitte Passwort eingeben.'
  }
  if (isRegisterMode.value) {
    if (passwordConfirmation.value === '') {
      errors.password_confirmation = 'Bitte Passwort wiederholen.'
    } else if (passwordConfirmation.value !== password.value) {
      errors.password_confirmation = 'Die Passwörter stimmen nicht überein.'
    }
  }
  return errors
}

async function submit(): Promise<void> {
  if (session.loading) return

  localErrors.value = {}
  const errors = validateInputs()
  if (Object.keys(errors).length > 0) {
    localErrors.value = errors
    return
  }

  const data: Credentials = {
    username: username.value.trim(),
    password: password.value,
  }

  if (isRegisterMode.value) {
    await session.register({
      ...data,
      password_confirmation: passwordConfirmation.value,
    })
  } else {
    await session.login(data)
  }
}

/** Fills the fields visibly and signs in with the test account in one step. */
async function useDemoAccount(): Promise<void> {
  if (session.loading) return

  setMode('login')
  localErrors.value = {}
  username.value = DEMO_CREDENTIALS.username
  password.value = DEMO_CREDENTIALS.password
  passwordConfirmation.value = ''

  await session.login({
    username: DEMO_CREDENTIALS.username,
    password: DEMO_CREDENTIALS.password,
  })
}
</script>

<template>
  <section
    class="login"
    aria-labelledby="login-title"
  >
    <div class="header">
      <h2 id="login-title">
        {{ heading }}
      </h2>
      <div
        class="toggle"
        role="group"
        aria-label="Anmelden oder registrieren"
      >
        <button
          type="button"
          :aria-pressed="!isRegisterMode"
          @click="setMode('login')"
        >
          Anmelden
        </button>
        <button
          type="button"
          :aria-pressed="isRegisterMode"
          @click="setMode('register')"
        >
          Registrieren
        </button>
      </div>
    </div>

    <p
      v-if="session.error"
      class="error-banner"
      role="alert"
    >
      {{ session.error }}
    </p>

    <form
      class="form"
      novalidate
      @submit.prevent="submit"
    >
      <div class="field">
        <label for="login-username">Benutzername</label>
        <input
          id="login-username"
          v-model="username"
          type="text"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          :aria-invalid="fieldError('username') !== ''"
          :aria-describedby="
            fieldError('username') !== '' ? fieldErrorId('username') : undefined
          "
        >
        <p
          v-if="fieldError('username')"
          :id="fieldErrorId('username')"
          class="field-error"
        >
          {{ fieldError('username') }}
        </p>
      </div>

      <div class="field">
        <label for="login-password">Passwort</label>
        <input
          id="login-password"
          v-model="password"
          type="password"
          :autocomplete="isRegisterMode ? 'new-password' : 'current-password'"
          :aria-invalid="fieldError('password') !== ''"
          :aria-describedby="fieldError('password') !== '' ? fieldErrorId('password') : undefined"
        >
        <p
          v-if="fieldError('password')"
          :id="fieldErrorId('password')"
          class="field-error"
        >
          {{ fieldError('password') }}
        </p>
      </div>

      <div
        v-if="isRegisterMode"
        class="field"
      >
        <label for="login-password-confirmation">Passwort wiederholen</label>
        <input
          id="login-password-confirmation"
          v-model="passwordConfirmation"
          type="password"
          autocomplete="new-password"
          :aria-invalid="fieldError('password_confirmation') !== ''"
          :aria-describedby="
            fieldError('password_confirmation') !== ''
              ? fieldErrorId('password_confirmation')
              : undefined
          "
        >
        <p
          v-if="fieldError('password_confirmation')"
          :id="fieldErrorId('password_confirmation')"
          class="field-error"
        >
          {{ fieldError('password_confirmation') }}
        </p>
      </div>

      <button
        class="button"
        type="submit"
        :disabled="session.loading"
      >
        {{ submitLabel }}
      </button>
    </form>

    <div class="demo">
      <p class="hint">
        Für die Demo steht ein fertiges Testkonto bereit.
      </p>
      <button
        class="button button--ghost"
        type="button"
        :disabled="session.loading"
        @click="useDemoAccount"
      >
        Demo-Zugang verwenden
      </button>
    </div>
  </section>
</template>

<style scoped>
.login {
  width: 100%;
  max-width: 26rem;
  margin: 0 auto;
  padding: var(--space-lg);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  margin-bottom: var(--space-md);
}

h2 {
  margin: 0;
  font-size: 1.25rem;
}

.toggle {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.toggle button {
  padding: var(--space-sm) var(--space-md);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: 0.875rem;
  cursor: pointer;
}

.toggle button[aria-pressed='true'] {
  background: var(--color-accent);
  color: var(--color-surface);
}

.error-banner {
  margin: 0 0 var(--space-md);
  padding: var(--space-sm) 0.75rem;
  border-radius: var(--radius-sm);
  background: var(--color-error-surface);
  color: var(--color-error);
  font-size: 0.875rem;
}

.form {
  display: grid;
  gap: var(--space-md);
}

.field {
  display: grid;
  gap: var(--space-sm);
}

label {
  font-size: 0.875rem;
  font-weight: 600;
}

input {
  width: 100%;
  padding: var(--space-sm) 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
}

input[aria-invalid='true'] {
  border-color: var(--color-error);
}

.field-error {
  margin: 0;
  color: var(--color-error);
  font-size: 0.875rem;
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

.button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.button--ghost {
  background: var(--color-surface);
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.demo {
  display: grid;
  gap: var(--space-sm);
  margin-top: var(--space-lg);
  padding-top: var(--space-md);
  border-top: 1px solid var(--color-border);
}

.hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}
</style>
