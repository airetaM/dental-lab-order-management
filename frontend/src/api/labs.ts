import { request } from './client'
import type { Paginated } from '@/types/orders'
import type { Lab } from '@/types/lab'

/** `GET /api/labs/` – master data, by default only active labs. */
export const fetchLabs = (activeOnly = true): Promise<Paginated<Lab>> =>
  request<Paginated<Lab>>(activeOnly ? '/labs/?active=true' : '/labs/')
