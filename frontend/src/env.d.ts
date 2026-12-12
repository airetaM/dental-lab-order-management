/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const komponente: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default komponente
}

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
}
