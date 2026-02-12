/**
 * Purpose: React entry point and global stylesheet wiring.
 * Contract: Mounts the App component into #root.
 * Why: Keep bootstrap logic minimal and predictable.
 * Verify: App renders on http://localhost:5173.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
