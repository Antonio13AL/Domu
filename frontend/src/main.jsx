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
import ErrorBoundary from './components/layout/ErrorBoundary.jsx'
import ToastHost from './components/layout/ToastHost.jsx'
import { registerAuthContext } from './api/client.js'
import { useAuthStore } from './stores/authStore.js'

// Cableado cliente <-> store sin ciclo de imports (inyección): el
// cliente lee el token del store y, ante un 401, cierra la sesión.
registerAuthContext({
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
})

// Límite de errores en la raíz: captura cualquier fallo de render del
// árbol (vistas, layouts, guards) y muestra un fallback accesible con
// reintento en lugar de una pantalla en blanco. El host de toasts vive
// dentro del límite: un fallo al pintar un toast tampoco deja la app
// sin cubrir.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <ToastHost />
    </ErrorBoundary>
  </StrictMode>,
)
