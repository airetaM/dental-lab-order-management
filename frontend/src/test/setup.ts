// Globale Testvorbereitung.
//
// Node 26 bringt ein eigenes, standardmäßig inaktives `localStorage` mit, das
// die Implementierung von happy-dom in dieser Umgebung verdeckt. Der
// Sitzungs-Store liest das Token beim Anlegen direkt aus `localStorage`,
// deshalb bekommt der Test hier einen kleinen In-Memory-Speicher.

function istBrauchbarerSpeicher(wert: unknown): wert is Storage {
  return (
    typeof wert === 'object' &&
    wert !== null &&
    typeof (wert as Storage).getItem === 'function' &&
    typeof (wert as Storage).setItem === 'function' &&
    typeof (wert as Storage).removeItem === 'function' &&
    typeof (wert as Storage).clear === 'function'
  )
}

function baueSpeicher(): Storage {
  const daten = new Map<string, string>()

  return {
    get length() {
      return daten.size
    },
    key(index: number) {
      return Array.from(daten.keys())[index] ?? null
    },
    getItem(schluessel: string) {
      return daten.get(schluessel) ?? null
    },
    setItem(schluessel: string, wert: string) {
      daten.set(String(schluessel), String(wert))
    },
    removeItem(schluessel: string) {
      daten.delete(schluessel)
    },
    clear() {
      daten.clear()
    },
  }
}

const umgebungsspeicher = typeof window !== 'undefined' ? window.localStorage : undefined

Object.defineProperty(globalThis, 'localStorage', {
  value: istBrauchbarerSpeicher(umgebungsspeicher) ? umgebungsspeicher : baueSpeicher(),
  configurable: true,
  writable: true,
})
