const datumsformat = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const zeitpunktformat = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/**
 * Formatiert ein Datum aus der API (`YYYY-MM-DD`) für die Anzeige.
 * Leere und ungültige Werte werden unverändert zurückgegeben, damit die
 * Tabelle nichts erfindet.
 */
export function formatiereDatum(wert: string): string {
  const bereinigt = wert.trim()
  if (bereinigt === '') return ''

  const datum = new Date(`${bereinigt}T00:00:00`)
  if (Number.isNaN(datum.getTime())) return wert

  return datumsformat.format(datum)
}

/**
 * Formatiert einen Zeitpunkt aus der API (ISO 8601) deutsch mit Uhrzeit.
 * Leere und ungültige Werte werden unverändert zurückgegeben.
 */
export function formatiereZeitpunkt(wert: string): string {
  const bereinigt = wert.trim()
  if (bereinigt === '') return ''

  const zeitpunkt = new Date(bereinigt)
  if (Number.isNaN(zeitpunkt.getTime())) return wert

  return zeitpunktformat.format(zeitpunkt)
}
