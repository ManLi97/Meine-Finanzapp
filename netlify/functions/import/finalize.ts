/**
 * Purpose: Optional finalize step after import to update settings balances.
 * Contract: Accepts balance fields and upserts the Settings record.
 * Why: Keep import-related balance updates in a single endpoint if desired.
 * Verify: POST /api/import/finalize updates current balances.
 */
import type { Handler } from '@netlify/functions'
import { requireAppToken } from '../_lib/auth'
import { createRecords, getSettingsTable, listRecords, updateRecord } from '../_lib/airtable'
import { errorResponse, jsonResponse, parseJsonBody } from '../_lib/http'

type FinalizePayload = {
  current_balance_DE?: number
  current_balance_DE_date?: string
  current_balance_ES?: number
  current_balance_ES_date?: string
}

export const handler: Handler = async (event) => {
  const authError = requireAppToken(event.headers)
  if (authError) return authError

  if (event.httpMethod !== 'POST') return errorResponse(405, 'Method not allowed')

  const body = parseJsonBody<FinalizePayload>(event.body)
  if (!body) return errorResponse(400, 'Invalid JSON body')

  const table = getSettingsTable()
  try {
    const existing = await listRecords<FinalizePayload>(table, { maxRecords: 1 })
    if (existing.length) {
      const record = await updateRecord(table, existing[0].id, body)
      return jsonResponse(200, { id: record.id, ...record.fields })
    }

    const [record] = await createRecords(table, [{ fields: body }])
    return jsonResponse(200, { id: record.id, ...record.fields })
  } catch (error) {
    return errorResponse(500, 'Failed to finalize import', {
      message: (error as Error).message,
    })
  }
}
