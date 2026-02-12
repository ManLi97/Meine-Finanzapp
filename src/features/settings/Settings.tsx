/**
 * Purpose: Manage app passcode and balance anchors for dashboard logic.
 * Contract: Saves APP_TOKEN locally and updates Settings via API.
 * Why: Keep authentication simple and balances editable.
 * Verify: Save settings and confirm dashboard recalculates.
 */
import { useEffect, useState } from 'react'
import type { Settings } from '../../types'
import { fetchSettings, getToken, setToken, updateSettings } from '../../api/client'

type SettingsProps = {
  onTokenChange?: (token: string) => void
}

const SettingsScreen = ({ onTokenChange }: SettingsProps) => {
  const [tokenInput, setTokenInput] = useState(getToken())
  const [settings, setSettings] = useState<Settings | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [deBalance, setDeBalance] = useState('')
  const [deDate, setDeDate] = useState('')
  const [esBalance, setEsBalance] = useState('')
  const [esDate, setEsDate] = useState('')

  useEffect(() => {
    const loadSettings = async () => {
      const currentToken = getToken()
      if (!currentToken) {
        setLoading(false)
        return
      }
      setLoading(true)
      setError('')
      try {
        const record = await fetchSettings()
        setSettings(record)
        if (record) {
          setDeBalance(record.current_balance_DE?.toString() || '')
          setDeDate(record.current_balance_DE_date || '')
          setEsBalance(record.current_balance_ES?.toString() || '')
          setEsDate(record.current_balance_ES_date || '')
        }
      } catch (loadError) {
        setError((loadError as Error).message)
      } finally {
        setLoading(false)
      }
    }
    loadSettings()
  }, [])

  const handleSave = async () => {
    setError('')
    setStatus('')
    const savedToken = setToken(tokenInput)
    onTokenChange?.(savedToken)

    const parseValue = (value: string) => {
      if (!value.trim()) return undefined
      const parsed = Number.parseFloat(value.replace(',', '.'))
      return Number.isNaN(parsed) ? undefined : parsed
    }

    try {
      const updated = await updateSettings({
        id: settings?.id,
        current_balance_DE: parseValue(deBalance),
        current_balance_DE_date: deDate || undefined,
        current_balance_ES: parseValue(esBalance),
        current_balance_ES_date: esDate || undefined,
      })
      setSettings(updated)
      setStatus('Saved.')
    } catch (saveError) {
      setError((saveError as Error).message)
    }
  }

  return (
    <section className="panel">
      <h2>Settings</h2>
      {loading && <p className="muted">Loading...</p>}
      {error && <p className="error">{error}</p>}

      <div className="form-grid">
        <label className="field">
          <span>App passcode</span>
          <input
            type="password"
            value={tokenInput}
            onChange={(event) => setTokenInput(event.target.value)}
          />
        </label>
      </div>

      <h3>Current Balances</h3>
      <div className="form-grid">
        <label className="field">
          <span>DE_VR balance</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={deBalance}
            onChange={(event) => setDeBalance(event.target.value)}
          />
        </label>
        <label className="field">
          <span>DE_VR balance date</span>
          <input type="date" value={deDate} onChange={(event) => setDeDate(event.target.value)} />
        </label>
        <label className="field">
          <span>ES_N26 balance</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={esBalance}
            onChange={(event) => setEsBalance(event.target.value)}
          />
        </label>
        <label className="field">
          <span>ES_N26 balance date</span>
          <input type="date" value={esDate} onChange={(event) => setEsDate(event.target.value)} />
        </label>
      </div>

      <p className="muted">N26 balance must be entered manually after CSV import.</p>

      {status && <p className="success">{status}</p>}

      <div className="actions">
        <button type="button" onClick={handleSave}>
          Save Settings
        </button>
      </div>
    </section>
  )
}

export default SettingsScreen
