import { describe, expect, it } from 'vitest'
import { formatiereDatum } from './datum'

describe('formatiereDatum', () => {
  it('formatiert ein ISO-Datum deutsch', () => {
    expect(formatiereDatum('2026-12-20')).toBe('20.12.2026')
  })

  it('gibt leere Werte unverändert zurück', () => {
    expect(formatiereDatum('')).toBe('')
    expect(formatiereDatum('   ')).toBe('')
  })

  it('lässt ungültige Werte stehen', () => {
    expect(formatiereDatum('kein Datum')).toBe('kein Datum')
  })
})
