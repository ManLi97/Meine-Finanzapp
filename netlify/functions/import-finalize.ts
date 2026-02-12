/**
 * Purpose: Netlify function entrypoint for /api/import/finalize.
 * Contract: Delegates to the implementation in `import/finalize.ts`.
 * Why: Netlify only loads root-level function files by default.
 * Verify: Netlify dev logs show “Loaded function import-finalize”.
 */
export { handler } from './import/finalize'

