/**
 * Purpose: Transactions list with filters and inline edit/delete.
 * Contract: Filters by month/account/category and groups by date.
 * Why: Provide the core overview and editing workflow.
 * Verify: Edit and delete entries, then refresh to confirm changes.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Account, Transaction } from '../../types'
import { deleteTransaction, fetchTransactions, updateTransaction } from '../../api/client'
import { formatCurrency, formatDateLabel, getMonthRange, getRecentMonths, todayIso } from '../../lib/format'

type TransactionsListProps = {
  categories: string[]
  onChanged?: () => void
}

const calcAmount = (transaction: Transaction) =>
  transaction.amount ??
  (transaction.income || 0) - (transaction.expense || 0)

const TransactionsList = ({ categories, onChanged }: TransactionsListProps) => {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [month, setMonth] = useState(todayIso().slice(0, 7))
  const [account, setAccount] = useState<Account | 'ALL'>('ALL')
  const [category, setCategory] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [editType, setEditType] = useState<'income' | 'expense'>('expense')
  const [editAmount, setEditAmount] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editAccount, setEditAccount] = useState<Account>('DE_VR')
  const [editDate, setEditDate] = useState('')
  const [editMerchant, setEditMerchant] = useState('')
  const [editNote, setEditNote] = useState('')

  const months = useMemo(() => ['ALL', ...getRecentMonths(12)], [])

  const loadTransactions = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const range = month === 'ALL' ? null : getMonthRange(month)
      const records = await fetchTransactions({
        from: range?.from,
        to: range?.to,
        account,
        category: category.trim() || undefined,
      })
      setTransactions(records)
    } catch (loadError) {
      setError((loadError as Error).message)
    } finally {
      setLoading(false)
    }
  }, [month, account, category])

  useEffect(() => {
    loadTransactions()
  }, [loadTransactions])

  const grouped = useMemo(() => {
    const buckets: Record<string, Transaction[]> = {}
    transactions.forEach((transaction) => {
      const key = transaction.date
      if (!buckets[key]) buckets[key] = []
      buckets[key].push(transaction)
    })
    return Object.entries(buckets).sort((a, b) => (a[0] > b[0] ? -1 : 1))
  }, [transactions])

  const openEdit = (transaction: Transaction) => {
    const amountValue = calcAmount(transaction)
    setEditing(transaction)
    setEditType(amountValue >= 0 ? 'income' : 'expense')
    setEditAmount(Math.abs(amountValue).toFixed(2))
    setEditCategory(transaction.category || '')
    setEditAccount(transaction.account)
    setEditDate(transaction.date)
    setEditMerchant(transaction.merchant || '')
    setEditNote(transaction.note || '')
  }

  const handleUpdate = async () => {
    if (!editing) return
    const parsedAmount = Number.parseFloat(editAmount.replace(',', '.'))
    if (!parsedAmount || Number.isNaN(parsedAmount)) {
      setError('Please enter a valid amount.')
      return
    }
    try {
      await updateTransaction(editing.id, {
        date: editDate,
        account: editAccount,
        category: editCategory.trim() || undefined,
        merchant: editMerchant.trim() || undefined,
        note: editNote.trim() || undefined,
        income: editType === 'income' ? parsedAmount : undefined,
        expense: editType === 'expense' ? parsedAmount : undefined,
      })
      setEditing(null)
      await loadTransactions()
      onChanged?.()
    } catch (updateError) {
      setError((updateError as Error).message)
    }
  }

  const handleDelete = async (transactionId: string) => {
    const confirmed = window.confirm('Delete this transaction?')
    if (!confirmed) return
    try {
      await deleteTransaction(transactionId)
      await loadTransactions()
      onChanged?.()
    } catch (deleteError) {
      setError((deleteError as Error).message)
    }
  }

  return (
    <section className="panel">
      <h2>Transactions</h2>
      <div className="filters">
        <label className="field">
          <span>Month</span>
          <select value={month} onChange={(event) => setMonth(event.target.value)}>
            {months.map((value) => (
              <option key={value} value={value}>
                {value === 'ALL' ? 'All' : value}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Account</span>
          <select value={account} onChange={(event) => setAccount(event.target.value as Account | 'ALL')}>
            <option value="ALL">All</option>
            <option value="DE_VR">DE_VR</option>
            <option value="ES_N26">ES_N26</option>
          </select>
        </label>
        <label className="field">
          <span>Category</span>
          <input
            list="filter-category-options"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
          <datalist id="filter-category-options">
            {categories.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </label>
      </div>

      {loading && <p className="muted">Loading...</p>}
      {error && <p className="error">{error}</p>}

      {grouped.length === 0 && !loading ? (
        <p className="muted">No transactions found.</p>
      ) : (
        grouped.map(([date, items]) => (
          <div key={date} className="group">
            <h3>{formatDateLabel(date)}</h3>
            <ul className="list">
              {items.map((transaction) => {
                const amountValue = calcAmount(transaction)
                const isExpense = amountValue < 0
                return (
                  <li key={transaction.id} className="list-item">
                    <div className="list-main">
                      <div className="list-title">
                        {transaction.merchant || transaction.category || 'Untitled'}
                      </div>
                      <div className="list-sub">
                        {transaction.category || 'No category'} · {transaction.account}
                      </div>
                    </div>
                    <div className={`amount ${isExpense ? 'expense' : 'income'}`}>
                      {isExpense ? '-' : '+'}
                      {formatCurrency(Math.abs(amountValue))}
                    </div>
                    <div className="list-actions">
                      <button type="button" onClick={() => openEdit(transaction)}>
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDelete(transaction.id)}>
                        Delete
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        ))
      )}

      {editing && (
        <div className="modal">
          <div className="modal-card">
            <h3>Edit Transaction</h3>
            <div className="toggle-row">
              <button
                type="button"
                className={editType === 'expense' ? 'active' : ''}
                onClick={() => setEditType('expense')}
              >
                Expense
              </button>
              <button
                type="button"
                className={editType === 'income' ? 'active' : ''}
                onClick={() => setEditType('income')}
              >
                Income
              </button>
            </div>
            <div className="form-grid">
              <label className="field">
                <span>Amount</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={editAmount}
                  onChange={(event) => setEditAmount(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Category</span>
                <input
                  list="edit-category-options"
                  value={editCategory}
                  onChange={(event) => setEditCategory(event.target.value)}
                />
                <datalist id="edit-category-options">
                  {categories.map((option) => (
                    <option key={option} value={option} />
                  ))}
                </datalist>
              </label>
              <label className="field">
                <span>Account</span>
                <select
                  value={editAccount}
                  onChange={(event) => setEditAccount(event.target.value as Account)}
                >
                  <option value="DE_VR">DE_VR</option>
                  <option value="ES_N26">ES_N26</option>
                </select>
              </label>
              <label className="field">
                <span>Date</span>
                <input
                  type="date"
                  value={editDate}
                  onChange={(event) => setEditDate(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Merchant</span>
                <input value={editMerchant} onChange={(event) => setEditMerchant(event.target.value)} />
              </label>
              <label className="field">
                <span>Note</span>
                <textarea rows={2} value={editNote} onChange={(event) => setEditNote(event.target.value)} />
              </label>
            </div>
            <div className="actions">
              <button type="button" onClick={handleUpdate}>
                Save Changes
              </button>
              <button type="button" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default TransactionsList
