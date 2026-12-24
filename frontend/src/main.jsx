import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'
import { startOfflineSync } from './offline'
import { startImageFallback } from './imageFallback'
import { loadGuia } from './guia'

// App instalable que abre sin internet (service worker) + subida de lo registrado sin conexión
registerSW({ immediate: true })
startOfflineSync()
startImageFallback()
// Deja listos en memoria los datos de la Guía (autocompletar sin internet no depende de nada más)
setTimeout(() => loadGuia().catch(() => {}), 2000)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)