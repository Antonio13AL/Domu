/**
 * Store de interfaz (`uiStore`) de Domu.
 *
 * Estado transitorio de UI: toasts globales, panel lateral y modal activo.
 * No se persiste (nada de `localStorage`): todo se resetea en cada carga
 * de la aplicación.
 *
 * Diseño deliberadamente puro y acotado:
 *  - sin temporizadores: el cierre automático de un toast lo decide quien lo
 *    renderiza usando el campo `duration`;
 *  - sin payload en `openModal`: el nombre identifica el modal y los datos
 *    necesarios viven en el componente o hook que lo abre (p. ej. `useConfirm`);
 *  - la cola de toasts está limitada a `MAX_TOASTS` para no crecer sin control.
 */
import { create } from 'zustand';

/** Tipos admitidos para un toast. */
export const TOAST_TYPES = Object.freeze(['success', 'error', 'warning', 'info']);

/** Máximo de toasts visibles a la vez (los más antiguos se descartan). */
export const MAX_TOASTS = 4;

/** Duración por defecto de un toast (ms). */
export const DEFAULT_TOAST_DURATION = 5000;

/** Contador de identificadores de toast (transitorio, por módulo). */
let toastSequence = 0;

/** Selector de la lista de toasts. */
export const selectToasts = (state) => state.toasts;

/** Selector del estado del panel lateral. */
export const selectSidebarOpen = (state) => state.sidebarOpen;

/** Selector del modal activo (`null` si no hay ninguno). */
export const selectActiveModal = (state) => state.activeModal;

/**
 * Store de interfaz de Domu.
 *
 * @typedef {{id: string, type: 'success'|'error'|'warning'|'info', message: string, duration: number}} Toast
 */
export const useUiStore = create((set) => ({
  /** Cola de toasts visibles (máx. `MAX_TOASTS`). */
  toasts: [],
  /** ¿Está abierto el panel lateral? */
  sidebarOpen: false,
  /** Identificador del modal abierto (`null` si no hay ninguno). */
  activeModal: null,

  /**
   * Encola un toast y devuelve su identificador.
   *
   * @param {Object} options
   * @param {string} options.message - Mensaje en español para el usuario.
   * @param {'success'|'error'|'warning'|'info'} [options.type='info'] - Variante visual.
   * @param {number} [options.duration=5000] - Milisegundos que el host debe mostrarlo.
   * @returns {string|null} Id del toast o `null` si el mensaje no es válido.
   */
  showToast({ message, type = 'info', duration = DEFAULT_TOAST_DURATION } = {}) {
    if (typeof message !== 'string' || message.trim() === '') return null;

    toastSequence += 1;
    const toast = {
      id: `toast-${toastSequence}`,
      type: TOAST_TYPES.includes(type) ? type : 'info',
      message: message.trim(),
      duration: Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_TOAST_DURATION,
    };

    set((state) => ({ toasts: [...state.toasts, toast].slice(-MAX_TOASTS) }));
    return toast.id;
  },

  /**
   * Retira un toast de la cola (id desconocido: no-op).
   *
   * @param {string} id - Identificador devuelto por `showToast`.
   */
  dismissToast(id) {
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },

  /** Abre el panel lateral. */
  openSidebar: () => set({ sidebarOpen: true }),

  /** Cierra el panel lateral. */
  closeSidebar: () => set({ sidebarOpen: false }),

  /**
   * Abre un modal por identificador (sustituye al anterior).
   *
   * @param {string} name - Nombre del modal (p. ej. `'confirm'`).
   */
  openModal(name) {
    if (typeof name !== 'string' || name.trim() === '') return;
    set({ activeModal: name });
  },

  /** Cierra el modal activo. */
  closeModal: () => set({ activeModal: null }),
}));

/**
 * Resetea el store a su estado inicial (principalmente para tests).
 */
export function resetUiStore() {
  useUiStore.setState({ toasts: [], sidebarOpen: false, activeModal: null });
}
