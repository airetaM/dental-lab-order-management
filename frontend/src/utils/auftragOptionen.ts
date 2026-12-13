/**
 * Auswahlwerte und deutsche Labels für das Anlegen-Formular.
 *
 * Die Werte sind der Vertrag der API und entsprechen `backend/auftraege/choices.py`.
 * Bewusst statisch: ein frisches Konto hat noch keine Aufträge, aus denen sich
 * Optionen lernen ließen. Fachregeln (welches Material mit welchem Verfahren
 * zusammenpasst, wann Angulation erlaubt ist) stehen ausschließlich im Backend.
 */

export interface Auswahl {
  wert: string
  anzeige: string
}

export const INDIKATION_OPTIONEN: readonly Auswahl[] = [
  { wert: 'krone', anzeige: 'Krone' },
  { wert: 'bruecke', anzeige: 'Brücke' },
  { wert: 'teleskop', anzeige: 'Teleskop (Kombitechnik)' },
  { wert: 'steg', anzeige: 'Steg' },
  { wert: 'bruecke_verschraubt', anzeige: 'Verschraubte Brücke' },
  { wert: 'abutment', anzeige: 'Abutment' },
  { wert: 'schiene', anzeige: 'Schiene' },
  { wert: 'modellguss', anzeige: 'Modellguss' },
]

export const MATERIAL_OPTIONEN: readonly Auswahl[] = [
  { wert: 'zirkon_ml', anzeige: 'Zirkon ML' },
  { wert: 'cocr', anzeige: 'CoCr (gefräst)' },
  { wert: 'cocr_hybrid', anzeige: 'CoCr Hybrid' },
  { wert: 'titan', anzeige: 'Titan' },
  { wert: 'peek', anzeige: 'PEEK' },
  { wert: 'pmma', anzeige: 'PMMA' },
  { wert: 'gold', anzeige: 'Gold' },
]

export const VERFAHREN_OPTIONEN: readonly Auswahl[] = [
  { wert: 'fraesen', anzeige: 'Fräsen' },
  { wert: 'slm', anzeige: 'SLM' },
  { wert: 'hybrid', anzeige: 'Hybrid (SLM + Nachfräsen)' },
]

export const PRIORITAET_OPTIONEN: readonly Auswahl[] = [
  { wert: 'normal', anzeige: 'Normal' },
  { wert: 'express', anzeige: 'Express' },
]
