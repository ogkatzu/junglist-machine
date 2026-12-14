import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/michroma'
import '@fontsource/ibm-plex-mono/500.css'
import './ui/panel/panel.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
