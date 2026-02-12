/**
 * Purpose: Quick-add form optimized for mobile entry.
 * Contract: Creates a transaction with income/expense and minimal fields.
 * Why: Primary MVP workflow for daily tracking.
 * Verify: Add a transaction and see it in the list.
 */
import { useState } from 'react'
import type { Account } from '../../types'
import { createTransaction } from '../../api/client'
import { todayIso } from '../../lib/format'

type QuickAddProps = {
  categories: string[]
  onCreated?: () => void
}

const ACCOUNT_KEY = 'finance_default_account'

const getDefaultAccount = (): Account => {
  const stored = localStorage.getItem(ACCOUNT_KEY)
  return stored === 'DE_VR' || stored === 'ES_N26' ? stored : 'DE_VR'
}

const createExternalId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`

const QuickAdd = ({ categories, onCreated }: QuickAddProps) => {
  const [type, setType] = useState<'income' | 'expense'>('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [account, setAccount] = useState<Account>(getDefaultAccount())
  const [date, setDate] = useState(todayIso())
  const [merchant, setMerchant] = useState('')
  const [note, setNote] = useState('')
  const [status, setStatus] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const handleSave = async (resetAfter: boolean) => {
    setStatus('')
    const amountValue = Number.parseFloat(amount.replace(',', '.'))
    if (!amountValue || Number.isNaN(amountValue)) {
      setStatus('Please enter a valid amount.')
      return
    }
    setIsSaving(true)
    try {
      await createTransaction({
        date,
        account,
        category: category.trim() || undefined,
        merchant: merchant.trim() || undefined,
        note: note.trim() || undefined,
        income: type === 'income' ? amountValue : undefined,
        expense: type === 'expense' ? amountValue : undefined,
        external_id: createExternalId(),
      })
      localStorage.setItem(ACCOUNT_KEY, account)
      setStatus('Saved.')
      onCreated?.()
      if (resetAfter) {
        setAmount('')
        setCategory('')
        setMerchant('')
        setNote('')
        setDate(todayIso())
      }
    } catch (error) {
      setStatus((error as Error).message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="panel">
      <h2>Quick Add</h2>
      <div className="toggle-row">
        <button
          type="button"
          className={type === 'expense' ? 'active' : ''}
          onClick={() => setType('expense')}
        >
          Expense
        </button>
        <button
          type="button"
          className={type === 'income' ? 'active' : ''}
          onClick={() => setType('income')}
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
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Category</span>
          <input
            list="category-options"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
          <datalist id="category-options">
            {categories.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>Account</span>
          <select value={account} onChange={(event) => setAccount(event.target.value as Account)}>
            <option value="DE_VR">DE_VR</option>
            <option value="ES_N26">ES_N26</option>
          </select>
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className="field">
          <span>Merchant</span>
          <input value={merchant} onChange={(event) => setMerchant(event.target.value)} />
        </label>
        <label className="field">
          <span>Note</span>
          <textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
      </div>

      {status && <p className={status === 'Saved.' ? 'success' : 'error'}>{status}</p>}

      <div className="actions">
        <button type="button" onClick={() => handleSave(false)} disabled={isSaving}>
          Save
        </button>
        <button type="button" onClick={() => handleSave(true)} disabled={isSaving}>
          Save &amp; Add Another
        </button>
      </div>
    </section>
  )
}

export default QuickAdd
