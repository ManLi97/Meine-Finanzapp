/**
 * Purpose: Show balances, monthly spend, and runway estimate.
 * Contract: Uses Settings as anchor for balance calculations.
 * Why: Provide a quick financial overview without heavy analytics.
 * Verify: Update settings and confirm balances reflect new anchors.
 */
import { useEffect, useMemo, useState } from 'react'
import type { Settings, Transaction } from '../../types'
import { fetchSettings, fetchTransactions } from '../../api/client'
import { addDays, formatCurrency, getMonthRange, todayIso } from '../../lib/format'

type BalanceState = {
  deBalance?: number
  esBalance?: number
  total?: number
  spentThisMonth?: number
  runwayDays?: number | null
}

const sumAmount = (transactions: Transaction[]) =>
  transactions.reduce((total, transaction) => {
    const amount =
      transaction.amount ??
      (transaction.income || 0) - (transaction.expense || 0)
    return total + amount
  }, 0)

const sumExpenses = (transactions: Transaction[]) =>
  transactions.reduce((total, transaction) => total + (transaction.expense || 0), 0)

const Dashboard = () => {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [balanceState, setBalanceState] = useState<BalanceState>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const loadDashboard = async () => {
    setLoading(true)
    setError('')
    try {
      const settingsRecord = await fetchSettings()
      setSettings(settingsRecord)

      const today = todayIso()
      const monthRange = getMonthRange(today.slice(0, 7))
      const [deTransactions, esTransactions, monthTransactions, last30Days] =
        await Promise.all([
          settingsRecord?.current_balance_DE_date
            ? fetchTransactions({
                from: settingsRecord.current_balance_DE_date,
                to: today,
                account: 'DE_VR',
              })
            : Promise.resolve([]),
          settingsRecord?.current_balance_ES_date
            ? fetchTransactions({
                from: settingsRecord.current_balance_ES_date,
                to: today,
                account: 'ES_N26',
              })
            : Promise.resolve([]),
          fetchTransactions({
            from: monthRange.from,
            to: monthRange.to,
          }),
          fetchTransactions({
            from: addDays(today, -30),
            to: today,
          }),
        ])

      const deAnchor = settingsRecord?.current_balance_DE
      const esAnchor = settingsRecord?.current_balance_ES
      const hasDeAnchor = deAnchor !== undefined && !!settingsRecord?.current_balance_DE_date
      const hasEsAnchor = esAnchor !== undefined && !!settingsRecord?.current_balance_ES_date
      // Anchor balance is end-of-day, so the anchor date is exclusive (only count strictly after it).
      const deAnchorDate = settingsRecord?.current_balance_DE_date || ''
      const esAnchorDate = settingsRecord?.current_balance_ES_date || ''
      const deAfterAnchor = hasDeAnchor ? deTransactions.filter((tx) => tx.date > deAnchorDate) : []
      const esAfterAnchor = hasEsAnchor ? esTransactions.filter((tx) => tx.date > esAnchorDate) : []

      const deBalance = hasDeAnchor ? deAnchor + sumAmount(deAfterAnchor) : undefined
      const esBalance = hasEsAnchor ? esAnchor + sumAmount(esAfterAnchor) : undefined
      const hasBalance = deBalance !== undefined || esBalance !== undefined
      const totalBalance = hasBalance ? (deBalance ?? 0) + (esBalance ?? 0) : undefined

      const spentThisMonth = sumExpenses(monthTransactions)
      const avgDailyExpense = sumExpenses(last30Days) / 30
      const runwayDays =
        hasBalance && avgDailyExpense > 0 && totalBalance !== undefined
          ? Math.floor(totalBalance / avgDailyExpense)
          : null

      setBalanceState({
        deBalance,
        esBalance,
        total: totalBalance,
        spentThisMonth,
        runwayDays,
      })
    } catch (loadError) {
      setError((loadError as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const balanceDisplay = useMemo(() => {
    if (balanceState.total === undefined) return '—'
    return formatCurrency(balanceState.total)
  }, [balanceState.total])

  return (
    <section className="panel">
      <h2>Dashboard</h2>
      {loading && <p className="muted">Loading...</p>}
      {error && <p className="error">{error}</p>}
      {!settings && !loading && (
        <p className="muted">Set your current balances in Settings to anchor the totals.</p>
      )}
      {!loading && (
        <div className="dashboard-grid">
          <div className="stat">
            <span>Balance DE_VR</span>
            <strong>
              {balanceState.deBalance === undefined ? '—' : formatCurrency(balanceState.deBalance)}
            </strong>
          </div>
          <div className="stat">
            <span>Balance ES_N26</span>
            <strong>
              {balanceState.esBalance === undefined ? '—' : formatCurrency(balanceState.esBalance)}
            </strong>
          </div>
          <div className="stat">
            <span>Total Balance</span>
            <strong>{balanceDisplay}</strong>
          </div>
          <div className="stat">
            <span>Spent This Month</span>
            <strong>{formatCurrency(balanceState.spentThisMonth || 0)}</strong>
          </div>
          <div className="stat">
            <span>Runway (days)</span>
            <strong>{balanceState.runwayDays === null ? '—' : balanceState.runwayDays ?? '—'}</strong>
          </div>
        </div>
      )}
    </section>
  )
}

export default Dashboard
