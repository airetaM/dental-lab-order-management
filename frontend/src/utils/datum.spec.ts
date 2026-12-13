import { describe, expect, it } from 'vitest'
import { formatiereDatum, formatiereZeitpunkt } from './datum'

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

describe('formatiereZeitpunkt', () => {
  it('formatiert einen Zeitpunkt deutsch mit Uhrzeit', () => {
    expect(formatiereZeitpunkt('2026-12-10T09:00:00')).toBe('10.12.2026, 09:00')
  })

  it('gibt leere Werte unverändert zurück', () => {
    expect(formatiereZeitpunkt('')).toBe('')
    expect(formatiereZeitpunkt('   ')).toBe('')
  })

  it('lässt ungültige Werte stehen', () => {
    expect(formatiereZeitpunkt('kein Zeitpunkt')).toBe('kein Zeitpunkt')
  })
})
