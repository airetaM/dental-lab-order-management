import { anfrage } from './client'
import type { Kennzahlen } from '@/types/auftraege'

/** `GET /api/kennzahlen/` – Aggregate der Queue. */
export const ladeKennzahlen = (): Promise<Kennzahlen> => anfrage<Kennzahlen>('/kennzahlen/')
