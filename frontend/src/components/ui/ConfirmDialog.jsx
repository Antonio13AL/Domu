import { useRef } from 'react';
import Button from './Button.jsx';
import Modal from './Modal.jsx';
import styles from './ConfirmDialog.module.css';

/**
 * Diálogo de confirmación del kit de UI (patrón APG `alertdialog`).
 *
 * Compone `Modal` con `role="alertdialog"` para pedir una decisión
 * explícita antes de una acción (p. ej. eliminar una incidencia). El
 * foco inicial va al botón **Cancelar** (opción segura por defecto en
 * acciones destructivas) y `loading` deshabilita ambos botones para
 * evitar dobles envíos mientras la vista confirma en el servidor.
 *
 * @param {Object} props
 * @param {boolean} props.open - ¿Diálogo visible?
 * @param {() => void} props.onClose - Cancela (también `Escape` y el scrim).
 * @param {() => void} props.onConfirm - Confirma la acción.
 * @param {import('react').ReactNode} props.title - Título (obligatorio).
 * @param {import('react').ReactNode} props.message - Mensaje de la pregunta.
 * @param {string} [props.confirmLabel='Confirmar'] - Texto del botón de confirmación.
 * @param {string} [props.cancelLabel='Cancelar'] - Texto del botón de cancelar.
 * @param {'primary'|'secondary'|'ghost'|'success'} [props.confirmVariant='primary'] - Variante del botón de confirmación.
 * @param {boolean} [props.loading] - Deshabilita ambos botones (envío en curso).
 * @param {string} [props.className] - Clase adicional para el panel.
 * @returns {JSX.Element} `Modal` en modo `alertdialog`.
 */
export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  confirmVariant = 'primary',
  loading = false,
  className,
}) {
  const cancelRef = useRef(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      role="alertdialog"
      initialFocusRef={cancelRef}
      className={className}
      footer={
        <>
          <Button
            variant="secondary"
            ref={cancelRef}
            disabled={loading}
            onClick={onClose}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={confirmVariant}
            disabled={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className={styles.message}>{message}</p>
    </Modal>
  );
}
