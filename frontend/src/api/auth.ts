import { request } from './client'
import type { Credentials, Session, User } from '@/types/auth'

/** Create an account and return a token immediately. */
export const register = (data: Credentials): Promise<Session> =>
  request<Session>('/auth/register/', { method: 'POST', data })

/** Check the credentials and return the token. */
export const login = (data: Credentials): Promise<Session> =>
  request<Session>('/auth/login/', { method: 'POST', data })

/** Invalidate the token on the server. */
export const logout = (): Promise<void> => request<void>('/auth/logout/', { method: 'POST' })

/** Return the account for the stored token. */
export const fetchMe = (): Promise<{ user: User }> => request<{ user: User }>('/auth/me/')
