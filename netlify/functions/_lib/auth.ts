/**
 * Purpose: Enforce APP_TOKEN authentication for protected endpoints.
 * Contract: Returns a response on auth failure; otherwise null.
 * Why: Centralize token parsing and keep handlers consistent.
 * Verify: Call a protected endpoint without Authorization and get 401.
 */
import type { HandlerEvent, HandlerResponse } from '@netlify/functions'
import { errorResponse } from './http'

const getAuthHeader = (headers: HandlerEvent['headers']): string | undefined =>
  headers.authorization ?? headers.Authorization

const getBearerToken = (headers: HandlerEvent['headers']): string | null => {
  const header = getAuthHeader(headers)
  if (!header) return null
  const [scheme, value] = header.split(' ')
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !value) return null
  return value.trim()
}

export const requireAppToken = (headers: HandlerEvent['headers']): HandlerResponse | null => {
  const expected = process.env.APP_TOKEN
  if (!expected) {
    return errorResponse(500, 'APP_TOKEN is not configured')
  }

  const provided = getBearerToken(headers)
  if (!provided || provided !== expected) {
    return errorResponse(401, 'Unauthorized')
  }

  return null
}
