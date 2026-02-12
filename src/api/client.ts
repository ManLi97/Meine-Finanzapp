/**
 * Purpose: Minimal API client for Netlify functions with APP_TOKEN auth.
 * Contract: Throws on missing token; returns typed JSON responses.
 * Why: Keep fetch logic and headers centralized.
 * Verify: Save a passcode, then load transactions without 401s.
 */
import type { Account, Settings, SettingsResponse, Transaction, TransactionListResponse } from '../types'

const API_BASE = '/api'
const TOKEN_KEY = 'finance_app_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY) || ''

export const setToken = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) {
    localStorage.removeItem(TOKEN_KEY)
    return ''
  }
  localStorage.setItem(TOKEN_KEY, trimmed)
  return trimmed
}

export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

const apiFetch = async <T>(
  path: string,
  options: RequestInit = {},
  requireAuth = true,
): Promise<T> => {
  const headers = new Headers(options.headers)
  headers.set('Content-Type', 'application/json')

  if (requireAuth) {
    const token = getToken()
    if (!token) {
      throw new Error('Missing app passcode. Set it in Settings.')
    }
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers })
  const text = await response.text()
  const data = text ? (JSON.parse(text) as T) : ({} as T)

  if (!response.ok) {
    const message =
      (data as { error?: string }).error || `Request failed with status ${response.status}`
    throw new Error(message)
  }

  return data
}

export const fetchTransactions = async (params: {
  from?: string
  to?: string
  account?: Account | 'ALL'
  category?: string
}) => {
  const query = new URLSearchParams()
  if (params.from) query.set('from', params.from)
  if (params.to) query.set('to', params.to)
  if (params.account && params.account !== 'ALL') query.set('account', params.account)
  if (params.category) query.set('category', params.category)
  const suffix = query.toString() ? `?${query.toString()}` : ''
  const response = await apiFetch<TransactionListResponse>(`/transactions${suffix}`)
  return response.records
}

export const createTransaction = async (payload: Omit<Transaction, 'id' | 'amount'>) =>
  apiFetch<Transaction>('/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

export const updateTransaction = async (
  id: string,
  payload: Partial<Omit<Transaction, 'id' | 'amount'>>,
) =>
  apiFetch<Transaction>(`/transactions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })

export const deleteTransaction = async (id: string) =>
  apiFetch<{ ok: boolean }>(`/transactions/${id}`, { method: 'DELETE' })

export const fetchSettings = async () => {
  const response = await apiFetch<SettingsResponse>('/settings')
  return response.record
}

export const updateSettings = async (payload: Partial<Settings>) =>
  apiFetch<Settings>('/settings', { method: 'PATCH', body: JSON.stringify(payload) })

export const importChunk = async (payload: { account: Account; rows: unknown[] }) =>
  apiFetch<{
    created_count: number
    updated_count: number
    skipped_count: number
    failed_rows: { row: unknown; error: string }[]
  }>('/import/chunk', { method: 'POST', body: JSON.stringify(payload) })

export const finalizeImport = async (payload: Partial<Settings>) =>
  apiFetch<Settings>('/import/finalize', { method: 'POST', body: JSON.stringify(payload) })
