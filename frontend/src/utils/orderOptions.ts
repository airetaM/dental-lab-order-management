/**
 * Choice values and German labels for the create form.
 *
 * The values are the API contract and match `backend/orders/choices.py`.
 * Deliberately static: a fresh account has no orders from which options could
 * be learned. Business rules (which material fits which process, when
 * angulation is allowed) live exclusively in the backend.
 */

export interface SelectOption {
  value: string
  label: string
}

export const INDICATION_OPTIONS: readonly SelectOption[] = [
  { value: 'crown', label: 'Krone' },
  { value: 'bridge', label: 'Brücke' },
  { value: 'telescope', label: 'Teleskop (Kombitechnik)' },
  { value: 'bar', label: 'Steg' },
  { value: 'screwed_bridge', label: 'Verschraubte Brücke' },
  { value: 'abutment', label: 'Abutment' },
  { value: 'splint', label: 'Schiene' },
  { value: 'cast_framework', label: 'Modellguss' },
]

export const MATERIAL_OPTIONS: readonly SelectOption[] = [
  { value: 'zirconia_ml', label: 'Zirkon ML' },
  { value: 'cocr', label: 'CoCr (gefräst)' },
  { value: 'cocr_hybrid', label: 'CoCr Hybrid' },
  { value: 'titanium', label: 'Titan' },
  { value: 'peek', label: 'PEEK' },
  { value: 'pmma', label: 'PMMA' },
  { value: 'gold', label: 'Gold' },
]

export const PROCESS_OPTIONS: readonly SelectOption[] = [
  { value: 'milling', label: 'Fräsen' },
  { value: 'slm', label: 'SLM' },
  { value: 'hybrid', label: 'Hybrid (SLM + Nachfräsen)' },
]

export const PRIORITY_OPTIONS: readonly SelectOption[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'express', label: 'Express' },
]
