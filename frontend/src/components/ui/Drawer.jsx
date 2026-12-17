import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import IconButton from './IconButton.jsx';
import styles from './Drawer.module.css';
import CloseIcon from "../../assets/close_outline.svg?react";

/**
 * Drawer del kit de UI (panel lateral accesible).
 *
 * @param {Object} props
 * @param {boolean} props.open - ¿Panel visible?
 * @param {() => void} props.onClose - Cierra el panel.
 * @param {import('react').ReactNode} props.title - Título (obligatorio: aporta el nombre accesible).
 * @param {'h2'|'h3'|'h4'|'h5'|'h6'} [props.titleAs='h2'] - Etiqueta del título.
 * @param {'right'|'left'} [props.side='right'] - Lateral de anclaje.
 * @param {import('react').ReactNode} props.children - Contenido del cuerpo.
 * @param {import('react').ReactNode} [props.footer] - Pie (acciones).
 * @param {import('react').RefObject<HTMLElement|null>} [props.initialFocusRef] - Elemento que recibe el foco inicial.
 * @param {string} [props.closeLabel='Cerrar'] - Nombre accesible del botón de cierre.
 * @param {string} [props.className] - Clase adicional para el panel.
 * @returns {JSX.Element|null} Panel lateral en portal o `null` cerrado.
 */
export default function Drawer({
  open,
  onClose,
  title,
  titleAs: Heading = 'h2',
  side = 'right',
  children,
  footer,
  initialFocusRef,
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

  const panelClasses = [
    styles.panel,
    side === 'left' ? styles['side-left'] : styles['side-right'],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return createPortal(
    <div className={styles.overlay} ref={overlayRef}>
      <div
        className={panelClasses}
        role="dialog"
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
            <CloseIcon width={20} height={20} />
          </IconButton>
        </div>

        <div className={styles.body}>{children}</div>

        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
