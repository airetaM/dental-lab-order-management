// Global test preparation.
//
// Node 26 ships its own inert `localStorage` that shadows the happy-dom
// implementation in this environment. The session store reads the token from
// `localStorage` directly when created, so the test gets a small in-memory
// store here.

function isUsableStorage(value: unknown): value is Storage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Storage).getItem === 'function' &&
    typeof (value as Storage).setItem === 'function' &&
    typeof (value as Storage).removeItem === 'function' &&
    typeof (value as Storage).clear === 'function'
  )
}

function createStorage(): Storage {
  const data = new Map<string, string>()

  return {
    get length() {
      return data.size
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null
    },
    getItem(key: string) {
      return data.get(key) ?? null
    },
    setItem(key: string, value: string) {
      data.set(String(key), String(value))
    },
    removeItem(key: string) {
      data.delete(key)
    },
    clear() {
      data.clear()
    },
  }
}

const environmentStorage = typeof window !== 'undefined' ? window.localStorage : undefined

Object.defineProperty(globalThis, 'localStorage', {
  value: isUsableStorage(environmentStorage) ? environmentStorage : createStorage(),
  configurable: true,
  writable: true,
})
