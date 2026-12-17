import { selectToasts, useUiStore } from '../../stores/uiStore.js';
import Toast from '../ui/Toast.jsx';
import styles from './ToastHost.module.css';

/**
 * Host global de toasts: pinta la cola de `uiStore` en dos regiones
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
