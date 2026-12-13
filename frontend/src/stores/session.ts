import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as api from '@/api/auth'
import { ApiError, registerSessionExpiry, toErrorDisplay, tokenStorage } from '@/api/client'
import type { Credentials, User } from '@/types/auth'

/**
 * Session: token, signed-in user and the auth actions.
 * The token is stored under `laborqueue.token` in `localStorage` and read from
 * there when the store is created.
 */
export const useSessionStore = defineStore('session', () => {
  const token = ref<string | null>(tokenStorage.read())
  const user = ref<User | null>(null)
  const loading = ref(false)
  const error = ref('')
  const fieldErrors = ref<Record<string, string>>({})

  const isAuthenticated = computed(() => token.value !== null && user.value !== null)

  function applyError(e: unknown): void {
    const display = toErrorDisplay(e)
    error.value = display.message
    fieldErrors.value = display.fields
  }

  function reset(): void {
    token.value = null
    user.value = null
    error.value = ''
    fieldErrors.value = {}
    tokenStorage.clear()
  }

  // A 401 (expired or invalid token) ends the session.
  registerSessionExpiry(reset)

  async function login(data: Credentials): Promise<boolean> {
    loading.value = true
    error.value = ''
    fieldErrors.value = {}
    try {
      const session = await api.login(data)
      tokenStorage.write(session.token)
      token.value = session.token
      user.value = session.user
      return true
    } catch (e: unknown) {
      applyError(e)
      return false
    } finally {
      loading.value = false
    }
  }

  async function register(data: Credentials): Promise<boolean> {
    loading.value = true
    error.value = ''
    fieldErrors.value = {}
    try {
      const session = await api.register(data)
      tokenStorage.write(session.token)
      token.value = session.token
      user.value = session.user
      return true
    } catch (e: unknown) {
      applyError(e)
      return false
    } finally {
      loading.value = false
    }
  }

  async function logout(): Promise<void> {
    try {
      if (token.value !== null) {
        await api.logout()
      }
    } catch {
      // Logging out in the browser must not fail because of a server response.
    } finally {
      reset()
    }
  }

  /** Loads the user for the stored token, e.g. after a page reload. */
  async function loadUser(): Promise<void> {
    if (token.value === null) return
    loading.value = true
    error.value = ''
    fieldErrors.value = {}
    try {
      const response = await api.fetchMe()
      user.value = response.user
    } catch (e: unknown) {
      if (e instanceof ApiError && e.isSessionExpired) {
        reset()
      } else {
        applyError(e)
      }
    } finally {
      loading.value = false
    }
  }

  return {
    token,
    user,
    loading,
    error,
    fieldErrors,
    isAuthenticated,
    login,
    register,
    logout,
    loadUser,
    reset,
  }
})
