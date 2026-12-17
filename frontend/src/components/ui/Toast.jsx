import { useEffect, useRef, useState } from 'react';
import IconButton from './IconButton.jsx';
import styles from './Toast.module.css';
import SuccessIcon from "../../assets/success.svg?react";
import ErrorIcon from "../../assets/error.svg?react";
import WarningIcon from "../../assets/warning.svg?react";
import InfoIcon from "../../assets/info.svg?react";
import CloseIcon from "../../assets/close.svg?react";

/**
 * Iconos SVG por tipo (decorativos: el texto ya nombra el estado).
 *
 * @type {Record<string, JSX.Element>}
 */
const VARIANT_ICONS = Object.freeze({
  success: (
    <SuccessIcon width={20} height={20} />
  ),
  error: (
    <ErrorIcon width={20} height={20} />
  ),
  warning: (
    <WarningIcon width={20} height={20} />
  ),
  info: (
    <InfoIcon width={20} height={20} />
  ),
});

/** Alias admitidos: `danger` se resuelve como `error` (misma semántica). */
const VARIANT_ALIASES = Object.freeze({ danger: 'error' });

/**
 * Aviso transitorio (toast) del kit de UI.
 *
 * @param {Object} props
 * @param {'success'|'error'|'warning'|'info'} [props.type='info'] - Tipo semántico (`danger` se acepta como alias de `error`).
 * @param {string} props.message - Mensaje en español (obligatorio; sin contenido no se renderiza nada).
 * @param {import('react').ReactNode} [props.title] - Frase introductoria.
 * @param {number} [props.duration=5000] - Milisegundos de auto-cierre (`0` lo desactiva).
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

  // Temporizador de cierre: al pausar (puntero/foco) se conserva lo que quede del tiempo; al reanudar se vuelve a programar con ese restante.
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
          <CloseIcon width={18} height={18} />
        </IconButton>
      ) : null}
    </div>
  );
}
