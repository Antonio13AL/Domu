import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import IconButton from './IconButton.jsx';
import styles from './Modal.module.css';

/**
 * Modal del kit de UI (superposición accesible).
 *
 * Superficie centrada sobre scrim (`--color-scrim`) con `role="dialog"`
 * (o `alertdialog` vía `role`), `aria-modal` y título asociado con
 * `aria-labelledby`. La lógica de accesibilidad vive en `useFocusTrap`:
 * trampa de foco, `Escape`, clic en el scrim, restauración del foco al
 * disparador y bloqueo de scroll.
 *
 * El componente es **controlado**: solo pinta cuando `open` es `true`
 * y todas las vías de cierre (botón `Cerrar`, `Escape`, scrim) invocan
 * `onClose`.
 *
 * @param {Object} props
 * @param {boolean} props.open - ¿Diálogo visible?
 * @param {() => void} props.onClose - Cierra el diálogo.
 * @param {import('react').ReactNode} props.title - Título (obligatorio: aporta el nombre accesible).
 * @param {'h2'|'h3'|'h4'|'h5'|'h6'} [props.titleAs='h2'] - Etiqueta del título.
 * @param {import('react').ReactNode} props.children - Contenido del cuerpo.
 * @param {import('react').ReactNode} [props.footer] - Pie (acciones).
 * @param {import('react').RefObject<HTMLElement|null>} [props.initialFocusRef] - Elemento que recibe el foco inicial.
 * @param {'dialog'|'alertdialog'} [props.role='dialog'] - Rol ARIA del panel.
 * @param {string} [props.closeLabel='Cerrar'] - Nombre accesible del botón de cierre.
 * @param {string} [props.className] - Clase adicional para el panel.
 * @returns {JSX.Element|null} Diálogo en portal o `null` cerrado.
 */
export default function Modal({
  open,
  onClose,
  title,
  titleAs: Heading = 'h2',
  children,
  footer,
  initialFocusRef,
  role = 'dialog',
  closeLabel = 'Cerrar',
  className,
}) {
  const overlayRef = useRef(null);
  const panelRef = useRef(null);
  const titleId = useId();

  useFocusTrap(open, {
    containerRef: panelRef,
    overlayRef,
    onDismiss: onClose,
    initialFocusRef,
  });

  if (!open) return null;

  const panelClasses = [styles.panel, className].filter(Boolean).join(' ');

  return createPortal(
    <div className={styles.overlay} ref={overlayRef}>
      <div
        className={panelClasses}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panelRef}
        tabIndex={-1}
      >
        <div className={styles.header}>
          <Heading className={styles.title} id={titleId}>
            {title}
          </Heading>
          <IconButton label={closeLabel} variant="ghost" onClick={onClose}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </IconButton>
        </div>

        <div className={styles.body}>{children}</div>

        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
