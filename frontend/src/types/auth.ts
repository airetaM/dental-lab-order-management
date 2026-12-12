/** Formen der Auth-Endpunkte unter `/api/auth/`. */

export interface Benutzer {
  id: number
  benutzername: string
}

export interface Sitzung {
  token: string
  benutzer: Benutzer
}

/** Eingabe für `POST /api/auth/registrieren/` und `POST /api/auth/anmelden/`. */
export interface AnmeldeDaten {
  benutzername: string
  passwort: string
  /** Nur bei der Registrierung: die API prüft die Wiederholung serverseitig. */
  passwort_wiederholung?: string
}
