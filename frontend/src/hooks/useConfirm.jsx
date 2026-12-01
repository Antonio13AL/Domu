/**
 * Hook `useConfirm`: diálogo de confirmación que resuelve una promesa booleana.
 *
 * El hook solo gestiona el estado y la promesa; el componente `ConfirmDialog`
 * se encarga del render accesible (focus trap, `Esc`).
 *
 * const { confirm, request, accept, dismiss } = useConfirm();
 *
 * const handleDelete = async () => {
 *   if (await confirm('¿Eliminar la incidencia?')) { ... }
 * };
 *
 */
import { useCallback, useRef, useState } from 'react';

/**
 * Crea el estado de un diálogo de confirmación.
 *
 * @returns {{
 *   confirm: (message: string, options?: object) => Promise<boolean>,
 *   request: {message: string, options: object}|null,
 *   isOpen: boolean,
 *   accept: () => void,
 *   dismiss: () => void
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
   * @param {object} [options] - Opciones para el `ConfirmDialog` (título, confirmar, cancelar…).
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

  return { confirm, request, isOpen: request !== null, accept, dismiss };
}

export default useConfirm;
