import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime } from './date'

describe('formatDate', () => {
  it('formats an ISO date in German', () => {
    expect(formatDate('2026-12-20')).toBe('20.12.2026')
  })

  it('returns empty values unchanged', () => {
    expect(formatDate('')).toBe('')
    expect(formatDate('   ')).toBe('')
  })

  it('leaves invalid values as they are', () => {
    expect(formatDate('kein Datum')).toBe('kein Datum')
  })
})

describe('formatDateTime', () => {
  it('formats a timestamp in German with time', () => {
    expect(formatDateTime('2026-12-10T09:00:00')).toBe('10.12.2026, 09:00')
  })

  it('returns empty values unchanged', () => {
    expect(formatDateTime('')).toBe('')
    expect(formatDateTime('   ')).toBe('')
  })

  it('leaves invalid values as they are', () => {
    expect(formatDateTime('kein Zeitpunkt')).toBe('kein Zeitpunkt')
  })
})
