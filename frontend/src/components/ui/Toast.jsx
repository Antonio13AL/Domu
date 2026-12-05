import { useEffect, useRef, useState } from 'react';
import IconButton from './IconButton.jsx';
import styles from './Toast.module.css';

/**
 * Iconos SVG por tipo (decorativos: el texto ya nombra el estado).
 * Mismos trazados que `Alert` para que la semántica visual coincida.
 * @type {Record<string, JSX.Element>}
 */
const VARIANT_ICONS = Object.freeze({
  success: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M10.6,16.6l7.05-7.05l-1.4-1.4L10.6,13.8L7.75,10.95l-1.4,1.4L10.6,16.6ZM12,22q-2.07,0-3.9-0.79q-1.82-0.79-3.17-2.14Q3.58,17.73 2.79,15.9T2,12Q2,9.92 2.79,8.1Q3.58,6.27 4.93,4.93Q6.28,3.57 8.1,2.79Q9.93,2 12,2t3.9,0.79t3.17,2.14q1.35,1.35 2.14,3.17Q22,9.92 22,12t-0.79,3.9t-2.14,3.17q-1.35,1.35-3.17,2.14T12,22Zm0-2q3.35,0 5.68-2.32T20,12T17.68,6.32T12,4T6.33,6.32T4,12t2.33,5.68T12,20Zm0-8Z" />
    </svg>
  ),
  error: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8.4,17L12,13.4L15.6,17L17,15.6L13.4,12L17,8.4L15.6,7L12,10.6L8.4,7L7,8.4L10.6,12L7,15.6L8.4,17ZM12,22q-2.07,0-3.9-0.79q-1.82-0.79-3.17-2.14Q3.58,17.73 2.79,15.9T2,12Q2,9.92 2.79,8.1Q3.58,6.27 4.93,4.93Q6.28,3.57 8.1,2.79Q9.93,2 12,2t3.9,0.79t3.17,2.14q1.35,1.35 2.14,3.17Q22,9.92 22,12t-0.79,3.9t-2.14,3.17q-1.35,1.35-3.17,2.14T12,22Zm0-2q3.35,0 5.68-2.32T20,12T17.68,6.32T12,4T6.33,6.32T4,12t2.33,5.68T12,20Zm0-8Z" />
    </svg>
  ),
  warning: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1,21L12,2L23,21H1Zm3.45-2h15.1L12,6L4.45,19Zm8.26-1.29Q13,17.43 13,17t-0.29-0.71T12,16t-0.71,0.29T11,17t0.29,0.71T12,18t0.71-0.29ZM11,15h2V10H11v5Zm1-2.5Z" />
    </svg>
  ),
  info: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M11,17h2V11H11v6Zm1.71-8.29Q13,8.42 13,8q0-0.43-0.29-0.71T12,7T11.29,7.29T11,8q0,0.42 0.29,0.71T12,9t0.71-0.29ZM12,22q-2.07,0-3.9-0.79q-1.82-0.79-3.17-2.14Q3.58,17.73 2.79,15.9T2,12Q2,9.92 2.79,8.1Q3.58,6.27 4.93,4.93Q6.28,3.57 8.1,2.79Q9.93,2 12,2t3.9,0.79t3.17,2.14q1.35,1.35 2.14,3.17Q22,9.92 22,12t-0.79,3.9t-2.14,3.17q-1.35,1.35-3.17,2.14T12,22Zm0-2q3.35,0 5.68-2.32T20,12T17.68,6.32T12,4T6.33,6.32T4,12t2.33,5.68T12,20Zm0-8Z" />
    </svg>
  ),
});

/** Alias admitidos: `danger` se resuelve como `error` (misma semántica). */
const VARIANT_ALIASES = Object.freeze({ danger: 'error' });

/**
 * Aviso transitorio (toast) del kit de UI.
 *
 * Tarjeta flotante de un solo mensaje: el **posicionamiento de la pila**
 * (esquina fija, animación de entrada) lo decide el host global de
 * `F1.7b`, que también mantiene montada la región `aria-live` persistente;
 * este componente aporta su propio rol y `aria-live` para que el anuncio
 * funcione aunque se monte aislado.
 *
 * - **Anuncio:** `role="alert"` + `aria-live="assertive"` para `error`
 *   (y alias `danger`); `role="status"` + `aria-live="polite"` para el
 *   resto; sobrescribible con `role` (`'none'` elimina ambos).
 * - **Cierre automático:** 5 s por defecto (`duration`), pausado mientras
 *   el puntero está encima o el foco está dentro (WCAG 2.2.1) y con el
 *   tiempo restante conservado al reanudar. `duration={0}` lo desactiva.
 *   El temporizador solo corre si hay `onClose` (el store permanece puro:
 *   el cierre lo decide este componente con el `duration` del toast).
 * - **Cierre manual:** botón «Cerrar» mientras se provea `onClose`.
 *
 * @param {Object} props
 * @param {'success'|'error'|'warning'|'info'} [props.type='info'] - Tipo
 *   semántico (`danger` se acepta como alias de `error`).
 * @param {string} props.message - Mensaje en español (obligatorio; sin
 *   contenido no se renderiza nada).
 * @param {import('react').ReactNode} [props.title] - Frase introductoria.
 * @param {number} [props.duration=5000] - Milisegundos de auto-cierre
 *   (`0` lo desactiva).
 * @param {() => void} [props.onClose] - Cierra el toast (botón y timer).
 * @param {'alert'|'status'|'none'} [props.role] - Fuerza el rol ARIA.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element|null} Tarjeta de aviso accesible.
 */
export default function Toast({
  type = 'info',
  message,
  title,
  duration = 5000,
  onClose,
  role,
  className,
}) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(duration);
  const onCloseRef = useRef(onClose);

  // Mantén la referencia al cierre actual sin reprogramar el temporizador.
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Un cambio de duración reinicia el tiempo restante.
  useEffect(() => {
    remainingRef.current = duration;
  }, [duration]);

  const resolvedType = VARIANT_ALIASES[type] ?? type;
  const autoDismiss = Number(duration) > 0 && typeof onClose === 'function';

  // Temporizador de cierre: al pausar (puntero/foco) se conserva lo que
  // quede del tiempo; al reanudar se vuelve a programar con ese restante.
  useEffect(() => {
    if (!autoDismiss || paused) return undefined;

    const startedAt = Date.now();
    const timerId = setTimeout(() => {
      onCloseRef.current?.();
    }, remainingRef.current);

    return () => {
      clearTimeout(timerId);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - startedAt),
      );
    };
  }, [autoDismiss, paused, duration]);

  if (!message) return null;

  const resolvedRole = role ?? (resolvedType === 'error' ? 'alert' : 'status');
  const liveRegion =
    resolvedRole === 'alert'
      ? 'assertive'
      : resolvedRole === 'status'
        ? 'polite'
        : undefined;
  const classes = [
    styles.toast,
    styles[`type-${resolvedType}`],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role={resolvedRole === 'none' ? undefined : resolvedRole}
      aria-live={resolvedRole === 'none' ? undefined : liveRegion}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className={styles.icon} aria-hidden="true">
        {VARIANT_ICONS[resolvedType] ?? VARIANT_ICONS.info}
      </span>
      <div className={styles.content}>
        {title ? <p className={styles.title}>{title}</p> : null}
        <p className={styles.message}>{message}</p>
      </div>
      {onClose ? (
        <IconButton
          label="Cerrar"
          variant="ghost"
          className={styles.close}
          onClick={onClose}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" />
          </svg>
        </IconButton>
      ) : null}
    </div>
  );
}
