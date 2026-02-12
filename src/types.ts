/**
 * Purpose: Shared app types for transactions, settings, and accounts.
 * Contract: Mirrors Airtable field names returned by the API.
 * Why: Keep UI, import, and API client aligned on data shape.
 * Verify: Type errors surface if API responses drift.
 */
export type Account = 'DE_VR' | 'ES_N26'

export type Transaction = {
  id: string
  date: string
  account: Account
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

export type Settings = {
  id: string
  current_balance_DE?: number
  current_balance_DE_date?: string
  current_balance_ES?: number
  current_balance_ES_date?: string
}

export type TransactionListResponse = { records: Transaction[] }
export type SettingsResponse = { record: Settings | null }
