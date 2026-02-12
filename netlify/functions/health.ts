/**
 * Purpose: Minimal health check endpoint for smoke testing.
 * Contract: Public endpoint returning `{ ok: true }`.
 * Why: Provide a quick sanity check during development and deployment.
 * Verify: GET /api/health returns HTTP 200 with ok=true.
 */
import type { Handler } from '@netlify/functions'
import { jsonResponse } from './_lib/http'

export const handler: Handler = async () => jsonResponse(200, { ok: true })
