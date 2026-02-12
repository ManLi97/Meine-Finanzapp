/**
 * Purpose: Shared date and currency helpers for UI.
 * Contract: All helpers return ISO dates or formatted display strings.
 * Why: Keep date math consistent across dashboard and filters.
 * Verify: Compare month filters and dashboard totals for consistency.
 */
export const toIsoDate = (date: Date) => date.toISOString().slice(0, 10)

export const parseIsoDate = (value: string) => new Date(`${value}T00:00:00`)

export const addDays = (value: string, days: number) => {
  const date = parseIsoDate(value)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

export const getMonthRange = (monthValue: string) => {
  const [year, month] = monthValue.split('-').map(Number)
  const start = new Date(year, month - 1, 1)
  const end = new Date(year, month, 0)
  return { from: toIsoDate(start), to: toIsoDate(end) }
}

export const getRecentMonths = (count = 12) => {
  const months: string[] = []
  const date = new Date()
  for (let i = 0; i < count; i += 1) {
    const year = date.getFullYear()
    const month = `${date.getMonth() + 1}`.padStart(2, '0')
    months.push(`${year}-${month}`)
    date.setMonth(date.getMonth() - 1)
  }
  return months
}

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value)

export const formatDateLabel = (value: string) =>
  new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(parseIsoDate(value))

export const todayIso = () => toIsoDate(new Date())
