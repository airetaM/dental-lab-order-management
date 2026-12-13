import type { Status } from '@/types/auftraege'

/**
 * Natürliche Reihenfolge der Status im Fertigungsdurchlauf.
 *
 * Nur eine Anzeige-Reihenfolge für Filter und Sortierung. Welche Übergänge
 * erlaubt sind, entscheidet ausschließlich das Backend.
 */
export const STATUS_REIHENFOLGE: Status[] = [
  'eingegangen',
  'geprueft',
  'in_fertigung',
  'nacharbeit',
  'versandt',
  'abgeschlossen',
  'storniert',
]
