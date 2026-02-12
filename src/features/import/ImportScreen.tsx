/**
 * Purpose: One-time CSV import UI with VR/N26 presets and progress.
 * Contract: Auto-detects format, normalizes rows, and imports in chunks.
 * Why: Seed ~1 year of history without exposing Airtable directly.
 * Verify: Import a CSV and see created/updated counts and no duplicates.
 */
import { useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import type { Account } from '../../types'
import { finalizeImport, importChunk } from '../../api/client'
import { formatCurrency, formatDateLabel } from '../../lib/format'
import { detectFormat, getNewestBalanceAnchor, normalizeRows, type NormalizedRow } from './normalize'

type ProgressState = {
  total: number
  done: number
  created: number
  updated: number
  failed: number
}

const emptyProgress: ProgressState = { total: 0, done: 0, created: 0, updated: 0, failed: 0 }

const chunkRows = <T,>(rows: T[], size = 10) => {
  const chunks: T[][] = []
  for (let i = 0; i < rows.length; i += size) {
    chunks.push(rows.slice(i, i + size))
  }
  return chunks
}

const ImportScreen = () => {
  const [format, setFormat] = useState<'VR' | 'N26' | null>(null)
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([])
  const [normalizedRows, setNormalizedRows] = useState<NormalizedRow[]>([])
  const [account, setAccount] = useState<Account>('DE_VR')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<ProgressState>(emptyProgress)
  const [isImporting, setIsImporting] = useState(false)
  const [setVrBalance, setSetVrBalance] = useState(false)
  const [newestBalanceRow, setNewestBalanceRow] = useState<NormalizedRow | null>(null)

  useEffect(() => {
    if (!format || !rawRows.length) return
    let cancelled = false
    ;(async () => {
      try {
        const rows = await normalizeRows(format, rawRows, account)
        if (cancelled) return
        setNormalizedRows(rows)
        setNewestBalanceRow(format === 'VR' ? getNewestBalanceAnchor(rows) : null)
      } catch (normalizeError) {
        if (cancelled) return
        setError((normalizeError as Error).message)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [format, rawRows, account])

  const previewRows = useMemo(() => normalizedRows.slice(0, 10), [normalizedRows])

  const handleFile = async (file: File) => {
    setError('')
    setProgress(emptyProgress)
    setSetVrBalance(false)
    setNewestBalanceRow(null)
    setNormalizedRows([])
    try {
      const text = await file.text()
      const parseWithDelimiter = (delimiter: string) =>
        Papa.parse<Record<string, string>>(text, {
          header: true,
          skipEmptyLines: true,
          delimiter,
        })

      const vrResult = parseWithDelimiter(';')
      const vrFormat = detectFormat(vrResult.meta.fields || [])
      if (vrFormat === 'VR') {
        setFormat('VR')
        setRawRows(vrResult.data || [])
        return
      }

      const n26Result = parseWithDelimiter(',')
      const n26Format = detectFormat(n26Result.meta.fields || [])
      if (n26Format === 'N26') {
        setFormat('N26')
        setRawRows(n26Result.data || [])
        return
      }

      setError('Unsupported CSV format. Expected VR or N26 headers.')
      setFormat(null)
      setRawRows([])
    } catch (parseError) {
      setError((parseError as Error).message)
    }
  }

  const handleImport = async () => {
    if (!format || !normalizedRows.length) return
    setIsImporting(true)
    setError('')
    setProgress({ total: normalizedRows.length, done: 0, created: 0, updated: 0, failed: 0 })

    try {
      for (const chunk of chunkRows(normalizedRows, 10)) {
        const result = await importChunk({ account, rows: chunk })
        setProgress((prev) => ({
          total: prev.total,
          done: prev.done + chunk.length,
          created: prev.created + result.created_count,
          updated: prev.updated + result.updated_count,
          failed: prev.failed + result.failed_rows.length,
        }))
      }

      if (
        format === 'VR' &&
        setVrBalance &&
        newestBalanceRow?.balance_after !== undefined
      ) {
        await finalizeImport({
          current_balance_DE: newestBalanceRow.balance_after,
          current_balance_DE_date: newestBalanceRow.date,
        })
      }
    } catch (importError) {
      setError((importError as Error).message)
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <section className="panel">
      <h2>CSV Import</h2>
      <p className="muted">
        Upload a VR or N26 CSV file to seed your history. Imports are idempotent.
      </p>

      <div className="form-grid">
        <label className="field">
          <span>CSV file</span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) {
                handleFile(file)
              }
            }}
          />
        </label>

        <label className="field">
          <span>Account</span>
          <select value={account} onChange={(event) => setAccount(event.target.value as Account)}>
            <option value="DE_VR">DE_VR</option>
            <option value="ES_N26">ES_N26</option>
          </select>
        </label>
      </div>

      <div className="info-row">
        <div>
          <strong>Detected format:</strong> {format || '—'}
        </div>
        <div>
          <strong>Rows:</strong> {normalizedRows.length || 0}
        </div>
      </div>

      {format === 'VR' && newestBalanceRow?.balance_after !== undefined ? (
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={setVrBalance}
            onChange={(event) => setSetVrBalance(event.target.checked)}
          />
          <span>
            Set current balance (DE) from newest row: {formatCurrency(newestBalanceRow.balance_after)} on{' '}
            {formatDateLabel(newestBalanceRow.date)}
          </span>
        </label>
      ) : format === 'N26' ? (
        <p className="muted">N26 CSV has no running balance. Set it manually in Settings.</p>
      ) : null}

      {previewRows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Merchant</th>
                <th>Income</th>
                <th>Expense</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {previewRows.map((row) => (
                <tr key={row.external_id}>
                  <td>{formatDateLabel(row.date)}</td>
                  <td>{row.merchant || '—'}</td>
                  <td>{row.income ? formatCurrency(row.income) : '—'}</td>
                  <td>{row.expense ? formatCurrency(row.expense) : '—'}</td>
                  <td>{row.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {error && <p className="error">{error}</p>}

      <div className="import-actions">
        <button
          type="button"
          onClick={handleImport}
          disabled={isImporting || !normalizedRows.length}
        >
          {isImporting ? 'Importing...' : 'Start Import'}
        </button>
        <div className="progress">
          <div
            className="progress-bar"
            style={{
              width: progress.total ? `${Math.round((progress.done / progress.total) * 100)}%` : '0%',
            }}
          />
        </div>
        <div className="progress-meta">
          <span>Created: {progress.created}</span>
          <span>Skipped duplicates: {progress.updated}</span>
          <span>Failed: {progress.failed}</span>
        </div>
      </div>
    </section>
  )
}

export default ImportScreen
