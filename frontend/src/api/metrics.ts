import { request } from './client'
import type { Metrics } from '@/types/orders'

/** `GET /api/metrics/` – queue aggregates. */
export const fetchMetrics = (): Promise<Metrics> => request<Metrics>('/metrics/')
