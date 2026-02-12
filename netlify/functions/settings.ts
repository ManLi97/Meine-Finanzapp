/**
 * Purpose: Read and update the single Settings record.
 * Contract: GET returns one record or null; PATCH upserts by record id.
 * Why: Keep balance anchors editable without exposing Airtable directly.
 * Verify: Update balances in Settings and see Dashboard refresh.
 */
import type { Handler } from '@netlify/functions'
import { requireAppToken } from './_lib/auth'
import { createRecords, getSettingsTable, listRecords, updateRecord } from './_lib/airtable'
import { errorResponse, jsonResponse, parseJsonBody } from './_lib/http'

type SettingsFields = {
  current_balance_DE?: number
  current_balance_DE_date?: string
  current_balance_ES?: number
  current_balance_ES_date?: string
}

type SettingsPayload = SettingsFields & { id?: string }

export const handler: Handler = async (event) => {
  const authError = requireAppToken(event.headers)
  if (authError) return authError

  const table = getSettingsTable()

  if (event.httpMethod === 'GET') {
    try {
      const records = await listRecords<SettingsFields>(table, {
        maxRecords: 1,
        fields: [
          'current_balance_DE',
          'current_balance_DE_date',
          'current_balance_ES',
          'current_balance_ES_date',
        ],
      })
      if (!records.length) return jsonResponse(200, { record: null })
      const record = records[0]
      return jsonResponse(200, { record: { id: record.id, ...record.fields } })
    } catch (error) {
      return errorResponse(500, 'Failed to load settings', {
        message: (error as Error).message,
      })
    }
  }

  if (event.httpMethod === 'PATCH') {
    const body = parseJsonBody<SettingsPayload>(event.body)
    if (!body) return errorResponse(400, 'Invalid JSON body')

    try {
      const { id, ...fields } = body
      if (id) {
        const record = await updateRecord<SettingsFields>(table, id, fields)
        return jsonResponse(200, { id: record.id, ...record.fields })
      }

      const existing = await listRecords<SettingsFields>(table, { maxRecords: 1 })
      if (existing.length) {
        const record = await updateRecord<SettingsFields>(table, existing[0].id, fields)
        return jsonResponse(200, { id: record.id, ...record.fields })
      }

      const [record] = await createRecords<SettingsFields>(table, [{ fields }])
      return jsonResponse(200, { id: record.id, ...record.fields })
    } catch (error) {
      return errorResponse(500, 'Failed to update settings', {
        message: (error as Error).message,
      })
    }
  }

  return errorResponse(405, 'Method not allowed')
}
