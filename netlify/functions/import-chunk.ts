/**
 * Purpose: Netlify function entrypoint for /api/import/chunk.
 * Contract: Delegates to the implementation in `import/chunk.ts`.
 * Why: Netlify only loads root-level function files by default.
 * Verify: Netlify dev logs show “Loaded function import-chunk”.
 */
export { handler } from './import/chunk'

