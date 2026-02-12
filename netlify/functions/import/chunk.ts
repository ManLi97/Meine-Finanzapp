/**
 * Purpose: Import transactions in 10-row upsert batches.
 * Contract: Upserts by external_id and returns created/updated/failed counts.
 * Why: Idempotent CSV imports without per-row lookups.
 * Verify: Re-import the same CSV and see updates counted, not duplicates.
 */
import type { Handler } from '@netlify/functions'
import { requireAppToken } from '../_lib/auth'
import { errorResponse, jsonResponse, parseJsonBody } from '../_lib/http'
import { getTransactionsTable, upsertRecords } from '../_lib/airtable'

type ImportRow = {
  date: string
  account?: string
  category?: string
  merchant?: string
  note?: string
  income?: number
  expense?: number
  external_id: string
  balance_after?: number
}

type ImportPayload = {
  account: 'DE_VR' | 'ES_N26'
  rows: ImportRow[]
}

const isAccount = (value: string): value is 'DE_VR' | 'ES_N26' => value === 'DE_VR' || value === 'ES_N26'

const chunkArray = <T>(items: T[], size: number): T[][] => {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

export const handler: Handler = async (event) => {
  const authError = requireAppToken(event.headers)
  if (authError) return authError

  if (event.httpMethod !== 'POST') return errorResponse(405, 'Method not allowed')

  const body = parseJsonBody<ImportPayload>(event.body)
  if (!body || !isAccount(body.account) || !Array.isArray(body.rows)) {
    return errorResponse(400, 'Invalid import payload')
  }

  const table = getTransactionsTable()
  const chunks = chunkArray(body.rows, 10)
  let createdCount = 0
  let updatedCount = 0
  const failedRows: { row: ImportRow; error: string }[] = []

  for (const chunk of chunks) {
    const invalidRows = chunk.filter(
      (row) =>
        !row ||
        !row.external_id ||
        !row.date ||
        (row.income === undefined && row.expense === undefined),
    )
    invalidRows.forEach((row) =>
      failedRows.push({ row, error: 'Missing required fields' }),
    )

    const records = chunk
      .filter(
        (row) =>
          row &&
          row.external_id &&
          row.date &&
          (row.income !== undefined || row.expense !== undefined),
      )
      .map((row) => ({
        fields: {
          date: row.date,
          account: body.account,
          category: row.category || undefined,
          merchant: row.merchant || undefined,
          note: row.note || undefined,
          income: row.income,
          expense: row.expense,
          external_id: row.external_id,
          balance_after: row.balance_after,
        },
      }))

    if (!records.length) continue

    try {
      const response = await upsertRecords(table, records)
      createdCount += response.createdRecords?.length ?? 0
      updatedCount += response.updatedRecords?.length ?? 0
    } catch (error) {
      const message = (error as Error).message
      chunk.forEach((row) => failedRows.push({ row, error: message }))
    }
  }

  return jsonResponse(200, {
    created_count: createdCount,
    updated_count: updatedCount,
    skipped_count: updatedCount,
    failed_rows: failedRows,
  })
}
