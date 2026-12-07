/**
 * Hook `useConfirm`: diálogo de confirmación que resuelve una promesa booleana.
 *
 * El hook solo gestiona el estado y la promesa; el componente `ConfirmDialog`
 * se encarga del render accesible (focus trap, `Esc`). El mapeo entre ambos
 * vive en `dialogProps`: la vista solo esparce las props y no puede
 * olvidar resolver la promesa ni dejar el `alertdialog` sin título.
 *
 * Uso:
 *
 * const { confirm, dialogProps } = useConfirm();
 *
 * const handleDelete = async () => {
 *   if (await confirm('¿Eliminar la incidencia?', {
 *     title: 'Eliminar incidencia',
 *     confirmLabel: 'Eliminar',
 *   })) { ... }
 * };
 *
 * // En el JSX de la vista:
 * <ConfirmDialog {...dialogProps} />
 *
 * Nota sobre `loading`: `accept()` cierra el diálogo de inmediato, así que
 * para mantenerlo abierto durante un envío al servidor hay que interceptar
 * `dialogProps.onConfirm` (envolver `accept()` tras la petición) sin repetir
 * el trabajo después de `await confirm()`.
 */
import { useCallback, useRef, useState } from 'react';

/** Título por defecto: evita un `alertdialog` sin nombre accesible. */
const DEFAULT_TITLE = 'Confirmar';

/**
 * Crea el estado de un diálogo de confirmación.
 *
 * @returns {{
 *   confirm: (message: string, options?: object) => Promise<boolean>,
 *   request: {message: string, options: object}|null,
 *   isOpen: boolean,
 *   accept: () => void,
 *   dismiss: () => void,
 *   dialogProps: {
 *     open: boolean,
 *     title: import('react').ReactNode,
 *     message: import('react').ReactNode,
 *     onClose: () => void,
 *     onConfirm: () => void,
 *     confirmLabel?: string,
 *     cancelLabel?: string,
 *     confirmVariant?: 'primary'|'secondary'|'ghost'|'success'
 *   }
 * }}
 */
export function useConfirm() {
  /** Entrada pendiente con su `resolve` (fuera del estado para no re-renderizar por él). */
  const pendingRef = useRef(null);
  const [request, setRequest] = useState(null);

  /**
   * Abre el diálogo y espera la respuesta del usuario.
   *
   * @param {string} message - Mensaje en español mostrado al usuario.
   * @param {object} [options] - Opciones para el `ConfirmDialog`:
   *   `title` (por defecto «Confirmar»), `confirmLabel`, `cancelLabel` y
   *   `confirmVariant`.
   * @returns {Promise<boolean>} `true` al aceptar, `false` al cancelar o cerrar.
   */
  const confirm = useCallback((message, options = {}) => {
    // Una nueva petición cancela la anterior para no acumular promesas.
    if (pendingRef.current) {
      const previous = pendingRef.current;
      pendingRef.current = null;
      previous.resolve(false);
    }

    return new Promise((resolve) => {
      pendingRef.current = { message, options, resolve };
      setRequest({ message, options });
    });
  }, []);

  /** Resuelve la petición pendiente con `true`. */
  const accept = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    setRequest(null);
    pending?.resolve(true);
  }, []);

  /** Resuelve la petición pendiente con `false` (cancelar, `Esc`, cierre). */
  const dismiss = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    setRequest(null);
    pending?.resolve(false);
  }, []);

  // Puente hacia `ConfirmDialog`: mapeo 1:1 listo para esparcir.
  // Se recalcula en cada render porque deriva de `request`; `onClose` y
  // `onConfirm` vienen fijos para que la promesa siempre se resuelva.
  // `confirmLabel`/`cancelLabel`/`confirmVariant` pueden llegar como
  // `undefined`: los defaults del componente se aplican solos.
  const options = request?.options ?? {};
  const dialogProps = {
    open: request !== null,
    title: options.title ?? DEFAULT_TITLE,
    message: request?.message ?? '',
    onClose: dismiss,
    onConfirm: accept,
    confirmLabel: options.confirmLabel,
    cancelLabel: options.cancelLabel,
    confirmVariant: options.confirmVariant,
  };

  return { confirm, request, isOpen: request !== null, accept, dismiss, dialogProps };
}

export default useConfirm;
