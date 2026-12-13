const dateFormat = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const dateTimeFormat = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/**
 * Formats a date from the API (`YYYY-MM-DD`) for display.
 * Empty and invalid values are returned unchanged so the table does not invent
 * anything.
 */
export function formatDate(value: string): string {
  const trimmed = value.trim()
  if (trimmed === '') return ''

  const date = new Date(`${trimmed}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value

  return dateFormat.format(date)
}

/**
 * Formats a timestamp from the API (ISO 8601) in German with time.
 * Empty and invalid values are returned unchanged.
 */
export function formatDateTime(value: string): string {
  const trimmed = value.trim()
  if (trimmed === '') return ''

  const timestamp = new Date(trimmed)
  if (Number.isNaN(timestamp.getTime())) return value

  return dateTimeFormat.format(timestamp)
}
