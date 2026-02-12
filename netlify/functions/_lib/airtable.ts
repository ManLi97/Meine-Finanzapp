/**
 * Purpose: Airtable API wrapper for Netlify functions.
 * Contract: Supports list, create, update, delete, and upsert in 10-record batches.
 * Why: Keep API calls consistent and centralize rate-limit handling.
 * Verify: Import a CSV chunk and confirm Airtable records are created/upserted.
 */
const AIRTABLE_API_BASE = 'https://api.airtable.com/v0'
const UPSERT_BATCH_LIMIT = 10

type AirtableRecord<TFields> = {
  id: string
  fields: TFields
  createdTime?: string
}

type AirtableListResponse<TFields> = {
  records: AirtableRecord<TFields>[]
  offset?: string
}

type AirtableUpsertResponse<TFields> = {
  records: AirtableRecord<TFields>[]
  createdRecords?: AirtableRecord<TFields>[]
  updatedRecords?: AirtableRecord<TFields>[]
}

type SortOption = { field: string; direction?: 'asc' | 'desc' }

type ListOptions = {
  filterByFormula?: string
  pageSize?: number
  maxRecords?: number
  fields?: string[]
  sort?: SortOption[]
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const requireEnv = (key: string): string => {
  const value = process.env[key]
  if (!value) {
    throw new Error(`Missing env: ${key}`)
  }
  return value
}

const getConfig = () => ({
  token: requireEnv('AIRTABLE_TOKEN'),
  baseId: requireEnv('AIRTABLE_BASE_ID'),
  transactionsTable: process.env.AIRTABLE_TRANSACTIONS_TABLE || 'Transactions',
  settingsTable: process.env.AIRTABLE_SETTINGS_TABLE || 'Settings',
})

const buildUrl = (baseId: string, table: string, options?: ListOptions, offset?: string) => {
  const url = new URL(`${AIRTABLE_API_BASE}/${baseId}/${encodeURIComponent(table)}`)
  if (options?.filterByFormula) url.searchParams.set('filterByFormula', options.filterByFormula)
  if (options?.pageSize) url.searchParams.set('pageSize', String(options.pageSize))
  if (options?.maxRecords) url.searchParams.set('maxRecords', String(options.maxRecords))
  if (offset) url.searchParams.set('offset', offset)
  options?.fields?.forEach((field) => url.searchParams.append('fields[]', field))
  options?.sort?.forEach((sort, index) => {
    url.searchParams.set(`sort[${index}][field]`, sort.field)
    if (sort.direction) url.searchParams.set(`sort[${index}][direction]`, sort.direction)
  })
  return url.toString()
}

const airtableRequest = async <T>(
  token: string,
  url: string,
  options: RequestInit,
  retryCount = 0,
): Promise<T> => {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })

  if (response.status === 429 && retryCount < 1) {
    await sleep(30_000)
    return airtableRequest<T>(token, url, options, retryCount + 1)
  }

  const text = await response.text()
  let data: T
  try {
    data = text ? (JSON.parse(text) as T) : ({} as T)
  } catch {
    data = ({ raw: text } as T)
  }

  if (!response.ok) {
    const dataAny = data as unknown as {
      error?: { type?: string; message?: string } | string
      raw?: string
    }
    const details =
      typeof dataAny?.error === 'string'
        ? dataAny.error
        : dataAny?.error && (dataAny.error.type || dataAny.error.message)
          ? `${dataAny.error.type ?? 'Error'}: ${dataAny.error.message ?? ''}`.trim()
          : dataAny?.raw
            ? `Raw: ${dataAny.raw}`.trim()
            : ''

    const error = new Error(
      `Airtable request failed: ${response.status}${details ? ` (${details})` : ''}`,
    )
    ;(error as Error & { data?: T }).data = data
    throw error
  }

  return data
}

export const listRecords = async <TFields>(
  table: string,
  options?: ListOptions,
): Promise<AirtableRecord<TFields>[]> => {
  const { token, baseId } = getConfig()
  const records: AirtableRecord<TFields>[] = []
  let offset: string | undefined

  do {
    const url = buildUrl(baseId, table, options, offset)
    const response = await airtableRequest<AirtableListResponse<TFields>>(token, url, {
      method: 'GET',
    })
    records.push(...response.records)
    offset = response.offset
  } while (offset)

  return records
}

export const createRecords = async <TFields>(
  table: string,
  records: { fields: TFields }[],
): Promise<AirtableRecord<TFields>[]> => {
  const { token, baseId } = getConfig()
  const url = `${AIRTABLE_API_BASE}/${baseId}/${encodeURIComponent(table)}`
  const response = await airtableRequest<{ records: AirtableRecord<TFields>[] }>(token, url, {
    method: 'POST',
    body: JSON.stringify({ records, typecast: true }),
  })
  return response.records
}

export const updateRecord = async <TFields>(
  table: string,
  recordId: string,
  fields: Partial<TFields>,
): Promise<AirtableRecord<TFields>> => {
  const { token, baseId } = getConfig()
  const url = `${AIRTABLE_API_BASE}/${baseId}/${encodeURIComponent(table)}/${recordId}`
  return airtableRequest<AirtableRecord<TFields>>(token, url, {
    method: 'PATCH',
    body: JSON.stringify({ fields, typecast: true }),
  })
}

export const deleteRecord = async (table: string, recordId: string): Promise<void> => {
  const { token, baseId } = getConfig()
  const url = `${AIRTABLE_API_BASE}/${baseId}/${encodeURIComponent(table)}/${recordId}`
  await airtableRequest<Record<string, unknown>>(token, url, { method: 'DELETE' })
}

export const upsertRecords = async <TFields>(
  table: string,
  records: { fields: TFields }[],
): Promise<AirtableUpsertResponse<TFields>> => {
  if (records.length > UPSERT_BATCH_LIMIT) {
    throw new Error(`Upsert batch exceeds ${UPSERT_BATCH_LIMIT} records`)
  }

  const { token, baseId } = getConfig()
  const url = `${AIRTABLE_API_BASE}/${baseId}/${encodeURIComponent(table)}`
  return airtableRequest<AirtableUpsertResponse<TFields>>(token, url, {
    method: 'PATCH',
    body: JSON.stringify({
      records,
      typecast: true,
      performUpsert: { fieldsToMergeOn: ['external_id'] },
    }),
  })
}

export const getTransactionsTable = () => getConfig().transactionsTable
export const getSettingsTable = () => getConfig().settingsTable
