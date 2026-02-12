/**
 * Purpose: Detect CSV formats and normalize rows into import-ready objects.
 * Contract: Returns normalized rows with external_id for upsert.
 * Why: Keep VR/N26 parsing rules isolated and testable.
 * Verify: Preview shows normalized dates/amounts before importing.
 */
import type { Account } from '../../types'

export type ImportFormat = 'VR' | 'N26'

export type NormalizedRow = {
  date: string
  account: Account
  category?: string
  merchant?: string
  note?: string
  income?: number
  expense?: number
  external_id: string
  balance_after?: number
}

const trimValue = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const getField = (row: Record<string, string>, key: string) =>
  row[key] ?? row[`\uFEFF${key}`] ?? ''

const parseGermanDate = (value: string) => {
  const [day, month, year] = value.split('.')
  if (!day || !month || !year) return ''
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

const parseGermanAmount = (value: string) => {
  const cleaned = value.replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '')
  return Number.parseFloat(cleaned)
}

const parseDotAmount = (value: string) => Number.parseFloat(value.replace(/[^0-9.-]/g, ''))

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')

const hashString = async (value: string) => {
  const data = new TextEncoder().encode(value)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return toHex(hash)
}

const normalizeHeader = (value: string) => value.replace(/^\uFEFF/, '').trim()

export const detectFormat = (headers: string[]) => {
  const normalized = headers.map(normalizeHeader)
  if (normalized.includes('Buchungstag')) return 'VR'
  if (normalized.includes('Booking Date')) return 'N26'
  return null
}

const buildAmountFields = (amount: number) => {
  if (Number.isNaN(amount)) return { income: undefined, expense: undefined }
  if (amount > 0) return { income: amount, expense: undefined }
  if (amount < 0) return { income: undefined, expense: Math.abs(amount) }
  return { income: undefined, expense: undefined }
}

const normalizeVrRow = async (row: Record<string, string>, account: Account) => {
  const date = parseGermanDate(trimValue(getField(row, 'Buchungstag')))
  const amount = parseGermanAmount(trimValue(getField(row, 'Betrag')))
  const balanceAfterRaw = trimValue(getField(row, 'Saldo nach Buchung'))
  const usage = trimValue(getField(row, 'Verwendungszweck'))
  const partner = trimValue(getField(row, 'Name Zahlungsbeteiligter'))
  const merchant = usage ? usage.split('/')[0].trim() : partner
  const noteParts = [trimValue(getField(row, 'Buchungstext')), usage, partner].filter(Boolean)
  const note = noteParts.join(' | ')
  const externalIdSource = [
    trimValue(getField(row, 'IBAN Auftragskonto')),
    trimValue(getField(row, 'Buchungstag')),
    trimValue(getField(row, 'Valutadatum')),
    trimValue(getField(row, 'Betrag')),
    trimValue(getField(row, 'Buchungstext')),
    usage,
  ].join('|')

  const { income, expense } = buildAmountFields(amount)
  const parsedBalance = balanceAfterRaw ? parseGermanAmount(balanceAfterRaw) : undefined
  const balanceAfter = parsedBalance !== undefined && !Number.isNaN(parsedBalance) ? parsedBalance : undefined

  return {
    date,
    account,
    merchant,
    note,
    income,
    expense,
    external_id: await hashString(externalIdSource),
    balance_after: balanceAfter,
  }
}

const normalizeN26Row = async (row: Record<string, string>, account: Account) => {
  const date = trimValue(getField(row, 'Booking Date'))
  const amount = parseDotAmount(trimValue(getField(row, 'Amount (EUR)')))
  const partnerName = trimValue(getField(row, 'Partner Name'))
  const noteParts = [
    trimValue(getField(row, 'Type')),
    trimValue(getField(row, 'Payment Reference')),
    trimValue(getField(row, 'Partner Iban')),
  ].filter(Boolean)
  const note = noteParts.join(' | ')
  const externalIdSource = [
    trimValue(getField(row, 'Booking Date')),
    trimValue(getField(row, 'Value Date')),
    trimValue(getField(row, 'Amount (EUR)')),
    partnerName,
    trimValue(getField(row, 'Type')),
    trimValue(getField(row, 'Payment Reference')),
  ].join('|')

  const { income, expense } = buildAmountFields(amount)

  return {
    date,
    account,
    merchant: partnerName,
    note,
    income,
    expense,
    external_id: await hashString(externalIdSource),
  }
}

export const normalizeRows = async (
  format: ImportFormat,
  rows: Record<string, string>[],
  account: Account,
) => {
  const normalized = await Promise.all(
    rows.map((row) => (format === 'VR' ? normalizeVrRow(row, account) : normalizeN26Row(row, account))),
  )
  return normalized.filter((row) => row.date && row.external_id)
}

export const getNewestBalanceAnchor = (rows: NormalizedRow[]) => {
  const withBalance = rows.filter((row) => row.balance_after !== undefined)
  if (!withBalance.length) return null
  return withBalance.reduce((latest, row) => {
    if (!latest) return row
    return row.date > latest.date ? row : latest
  }, withBalance[0])
}
