import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Load the family's own foods and recipes before anything reads the recipe lists.
import './lib/custom'
import { startSync } from './lib/sync'
import App from './App.tsx'

startSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline support for the installed app (production only, so it never caches the dev server).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
