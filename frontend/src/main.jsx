import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource/plus-jakarta-sans/400.css'
import '@fontsource/plus-jakarta-sans/500.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'

import './index.css'
import App from './App.jsx'
import { registerAuthContext } from './api/client.js'
import { useAuthStore } from './stores/authStore.js'

// Cableado cliente ↔ store sin ciclo de imports (inyección): el
// cliente lee el token del store y, ante un 401, cierra la sesión.
registerAuthContext({
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
