/**
 * Purpose: CRUD endpoint for Transactions.
 * Contract: GET filters by query; POST creates; PATCH/DELETE operate by id.
 * Why: Keep Airtable access behind a small, authenticated API surface.
 * Verify: Create, edit, and delete a transaction from the UI.
 */
import type { Handler } from '@netlify/functions'
import { requireAppToken } from './_lib/auth'
import { errorResponse, jsonResponse, parseJsonBody } from './_lib/http'
import { createRecords, deleteRecord, getTransactionsTable, listRecords, updateRecord } from './_lib/airtable'

type TransactionFields = {
  date: string
  account: string
  category?: string
  merchant?: string
  note?: string
  income?: number
  expense?: number
  amount?: number
  external_id?: string
  balance_after?: number
  is_recurring?: boolean
  created_at?: string
}

type TransactionInput = Omit<TransactionFields, 'amount' | 'created_at'> & { external_id: string }

const escapeFormulaValue = (value: string) => value.replace(/"/g, '\\"')

const buildFilter = (params: Record<string, string | undefined>) => {
  const filters: string[] = []
  if (params.from) {
    filters.push(`{date} >= DATETIME_PARSE("${escapeFormulaValue(params.from)}")`)
  }
  if (params.to) {
    filters.push(`{date} <= DATETIME_PARSE("${escapeFormulaValue(params.to)}")`)
  }
  if (params.account) {
    filters.push(`{account} = "${escapeFormulaValue(params.account)}"`)
  }
  if (params.category) {
    filters.push(`{category} = "${escapeFormulaValue(params.category)}"`)
  }
  if (!filters.length) return undefined
  return `AND(${filters.join(',')})`
}

const getRecordIdFromPath = (path: string) => {
  const cleanPath = path.replace(/\/+$/, '')
  const parts = cleanPath.split('/')
  const candidate = parts[parts.length - 1]
  if (!candidate || candidate === 'transactions') return null
  return candidate
}

export const handler: Handler = async (event) => {
  const authError = requireAppToken(event.headers)
  if (authError) return authError

  const table = getTransactionsTable()

  if (event.httpMethod === 'GET') {
    try {
      const filterByFormula = buildFilter(event.queryStringParameters || {})
      const records = await listRecords<TransactionFields>(table, {
        filterByFormula,
        fields: [
          'date',
          'account',
          'category',
          'merchant',
          'note',
          'income',
          'expense',
          'amount',
          'external_id',
          'balance_after',
          'is_recurring',
          'created_at',
        ],
        sort: [{ field: 'date', direction: 'desc' }],
      })
      const transactions = records.map((record) => ({ id: record.id, ...record.fields }))
      return jsonResponse(200, { records: transactions })
    } catch (error) {
      return errorResponse(500, 'Failed to list transactions', {
        message: (error as Error).message,
      })
    }
  }

  if (event.httpMethod === 'POST') {
    const body = parseJsonBody<TransactionInput>(event.body)
    if (!body || !body.date || !body.account || !body.external_id) {
      return errorResponse(400, 'Missing required transaction fields')
    }
    if (body.income === undefined && body.expense === undefined) {
      return errorResponse(400, 'Transaction must include income or expense')
    }
    try {
      const [record] = await createRecords<TransactionFields>(table, [{ fields: body }])
      return jsonResponse(200, { id: record.id, ...record.fields })
    } catch (error) {
      return errorResponse(500, 'Failed to create transaction', {
        message: (error as Error).message,
      })
    }
  }

  if (event.httpMethod === 'PATCH') {
    const recordId = getRecordIdFromPath(event.path)
    if (!recordId) return errorResponse(400, 'Missing transaction id')
    const body = parseJsonBody<Partial<TransactionInput>>(event.body)
    if (!body) return errorResponse(400, 'Invalid JSON body')
    try {
      const record = await updateRecord<TransactionFields>(table, recordId, body)
      return jsonResponse(200, { id: record.id, ...record.fields })
    } catch (error) {
      return errorResponse(500, 'Failed to update transaction', {
        message: (error as Error).message,
      })
    }
  }

  if (event.httpMethod === 'DELETE') {
    const recordId = getRecordIdFromPath(event.path)
    if (!recordId) return errorResponse(400, 'Missing transaction id')
    try {
      await deleteRecord(table, recordId)
      return jsonResponse(200, { ok: true })
    } catch (error) {
      return errorResponse(500, 'Failed to delete transaction', {
        message: (error as Error).message,
      })
    }
  }

  return errorResponse(405, 'Method not allowed')
}
