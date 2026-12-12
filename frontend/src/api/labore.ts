import { anfrage } from './client'
import type { Paginiert } from '@/types/auftraege'
import type { Labor } from '@/types/labor'

/** `GET /api/labore/` – Stammdaten, standardmäßig nur aktive Labore. */
export const ladeLabore = (nurAktiv = true): Promise<Paginiert<Labor>> =>
  anfrage<Paginiert<Labor>>(nurAktiv ? '/labore/?aktiv=true' : '/labore/')
