import { selectToasts, useUiStore } from '../../stores/uiStore.js';
import Toast from '../ui/Toast.jsx';
import styles from './ToastHost.module.css';

/**
 * Host global de toasts:
 *
 * Renderiza la cola de `uiStore` en dos regiones `aria-live` persistentes
 * que se montan desde el arranque incluso vacías (una región que aparece
 * junto con su contenido se anuncia de forma menos fiable):
 *
 * - `assertive` para `type="error"`: anuncio inmediato, mismo criterio
 *   que `role="alert"` en `Alert`/`Toast`;
 * - `polite` para el resto (`success`, `warning`, `info`).
 *
 * Cada `Toast` se renderiza con `role="none"`: el anuncio lo controla la
 * región del host y así no hay regiones anidadas (evita anuncios
 * dobles). El `role`/`aria-live` propios de `Toast` siguen vigentes
 * cuando se monta aislado, fuera de este host. El orden visual agrupa
 * los errores arriba, porque la región `assertive` se pinta primero.
 *
 * El store permanece sin timers: el cierre lo
 * decide `Toast` con el campo `duration` del toast y avisa al host vía
 * `onClose` → `dismissToast(id)`; el botón «Cerrar» usa el mismo camino.
 *
 * Posición fijo: esquina superior derecha bajo la topbar en escritorio
 * y abajo a todo el ancho en móvil (< 768 px). El contenedor es
 * `pointer-events: none` para no bloquear los clics de su área vacía;
 * solo las tarjetas recuperan el puntero (pausa al hover, botón Cerrar).
 *
 * Se monta en `main.jsx` dentro del `ErrorBoundary` raíz: un fallo al
 * pintar un toast no deja la aplicación sin cubrir.
 *
 * @returns {JSX.Element} Región de notificaciones (siempre montada).
 */
export default function ToastHost() {
  const toasts = useUiStore(selectToasts);
  const dismissToast = useUiStore((state) => state.dismissToast);

  const errors = toasts.filter((toast) => toast.type === 'error');
  const others = toasts.filter((toast) => toast.type !== 'error');

  /** Cablea un toast del store con su cierre. */
  const renderToast = (toast) => (
    <Toast
      key={toast.id}
      className={styles.toast}
      type={toast.type}
      message={toast.message}
      duration={toast.duration}
      role="none"
      onClose={() => dismissToast(toast.id)}
    />
  );

  return (
    <div className={styles.host} role="region" aria-label="Notificaciones">
      <div className={styles.region} aria-live="assertive">
        {errors.map(renderToast)}
      </div>
      <div className={styles.region} aria-live="polite">
        {others.map(renderToast)}
      </div>
    </div>
  );
}
