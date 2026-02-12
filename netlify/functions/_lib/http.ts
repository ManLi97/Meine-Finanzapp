/**
 * Purpose: Shared JSON helpers for Netlify functions responses.
 * Contract: Returns consistent JSON payloads and parses request bodies.
 * Why: Keep handlers small and consistent without extra boilerplate.
 * Verify: Call any endpoint and confirm JSON response headers.
 */
import type { HandlerResponse } from '@netlify/functions'

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

export const jsonResponse = (statusCode: number, payload: JsonValue): HandlerResponse => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(payload),
})

export const errorResponse = (
  statusCode: number,
  message: string,
  details?: JsonValue,
): HandlerResponse =>
  jsonResponse(statusCode, details ? { error: message, details } : { error: message })

export const parseJsonBody = <T>(body: string | null): T | null => {
  if (!body) return null
  try {
    return JSON.parse(body) as T
  } catch {
    return null
  }
}
