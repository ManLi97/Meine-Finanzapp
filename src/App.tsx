/**
 * Purpose: Main app shell with tab navigation and shared state.
 * Contract: Renders each MVP screen and keeps category suggestions fresh.
 * Why: Provide a simple, mobile-first layout without routing overhead.
 * Verify: Switch tabs and confirm each screen loads correctly.
 */
import { useState } from 'react'
import './App.css'
import QuickAdd from './features/quickAdd/QuickAdd'
import TransactionsList from './features/transactions/TransactionsList'
import Dashboard from './features/dashboard/Dashboard'
import SettingsScreen from './features/settings/Settings'
import ImportScreen from './features/import/ImportScreen'
import { fetchTransactions, getToken } from './api/client'
import { addDays, todayIso } from './lib/format'

type TabKey = 'quick' | 'transactions' | 'import' | 'dashboard' | 'settings'

type TabConfig = { key: TabKey; label: string }

const tabs: TabConfig[] = [
  { key: 'quick', label: 'Quick Add' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'import', label: 'Import' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'settings', label: 'Settings' },
]

const App = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('quick')
  const [categories, setCategories] = useState<string[]>([])
  const [token, setToken] = useState(getToken())
  const [categoryError, setCategoryError] = useState('')

  const loadCategories = async (tokenOverride?: string) => {
    const activeToken = tokenOverride ?? token
    if (!activeToken) return
    setCategoryError('')
    try {
      const today = todayIso()
      const records = await fetchTransactions({ from: addDays(today, -365), to: today })
      const values = records
        .map((record) => record.category)
        .filter((value): value is string => Boolean(value))
      setCategories(Array.from(new Set(values)).sort())
    } catch (error) {
      setCategoryError((error as Error).message)
    }
  }

  const handleTabChange = (nextTab: TabKey) => {
    setActiveTab(nextTab)
    if (nextTab === 'quick' || nextTab === 'transactions') {
      loadCategories()
    }
  }

  const handleTokenChange = (nextToken: string) => {
    setToken(nextToken)
    if (nextToken) {
      loadCategories(nextToken)
    } else {
      setCategories([])
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>Finance Mini-App</h1>
          <p className="muted">Track income, expenses, and balances across two accounts.</p>
        </div>
        <div className="token-status">
          Passcode: <strong>{token ? 'Set' : 'Missing'}</strong>
        </div>
      </header>

      {!token && (
        <div className="notice">
          Set your app passcode in Settings before using the API.
        </div>
      )}
      {categoryError && <div className="notice error">{categoryError}</div>}

      <nav className="tabs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={activeTab === tab.key ? 'active' : ''}
            onClick={() => handleTabChange(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main>
        {activeTab === 'quick' && (
          <QuickAdd categories={categories} onCreated={loadCategories} />
        )}
        {activeTab === 'transactions' && (
          <TransactionsList categories={categories} onChanged={loadCategories} />
        )}
        {activeTab === 'import' && <ImportScreen />}
        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'settings' && <SettingsScreen onTokenChange={handleTokenChange} />}
      </main>
    </div>
  )
}

export default App
