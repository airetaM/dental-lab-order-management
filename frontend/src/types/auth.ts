/** Shapes of the auth endpoints under `/api/auth/`. */

export interface User {
  id: number
  username: string
}

export interface Session {
  token: string
  user: User
}

/** Input for `POST /api/auth/register/` and `POST /api/auth/login/`. */
export interface Credentials {
  username: string
  password: string
  /** Registration only: the API checks the confirmation server-side. */
  password_confirmation?: string
}
