import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_TOAST_DURATION,
  MAX_TOASTS,
  resetUiStore,
  selectActiveModal,
  selectSidebarOpen,
  selectToasts,
  useUiStore,
} from '../src/stores/uiStore.js';

/** Pruebas: toasts, sidebar y modal activo. */

beforeEach(() => {
  resetUiStore();
});

describe('uiStore toasts', () => {
  // Estado inicial del store de interfaz.
  it('arranca sin toasts y con el modal/sidebar cerrados', () => {
    // Snapshot completo del store recién reseteado en beforeEach.
    const state = useUiStore.getState();

    expect(selectToasts(state)).toEqual([]);
    expect(selectSidebarOpen(state)).toBe(false);
    // Sin modal activo, sin sidebar y sin toasts al arrancar.
    expect(selectActiveModal(state)).toBeNull();
  });

  // Valores por defecto e id único devuelto por showToast.
  it('showToast encola con tipo y duración por defecto y devuelve el id', () => {
    // Solo se pasa el mensaje: tipo y duración salen de los valores por defecto.
    const id = useUiStore.getState().showToast({ message: 'Incidencia creada' });

    const [toast] = selectToasts(useUiStore.getState());
    // El id devuelto es exactamente con el que queda encolado.
    expect(id).toBe(toast.id);
    expect(toast).toMatchObject({
      type: 'info',
      message: 'Incidencia creada',
      duration: DEFAULT_TOAST_DURATION,
    });
  });

  // La cola es acotada: no debe crecer sin límite durante la sesión.
  it('respeta tipo y duración propios y descarta los más antiguos al superar el límite', () => {
    const store = useUiStore.getState();

    // Se inserta uno más del límite para forzar la salida del más antiguo.
    for (let i = 1; i <= MAX_TOASTS + 1; i += 1) {
      store.showToast({ message: `Aviso ${i}`, type: 'success', duration: 2000 });
    }

    const toasts = selectToasts(useUiStore.getState());
    expect(toasts).toHaveLength(MAX_TOASTS);
    // La cola es FIFO: el primero en entrar es el primero en salir.
    expect(toasts[0].message).toBe('Aviso 2');
    expect(toasts.at(-1)).toMatchObject({ message: `Aviso ${MAX_TOASTS + 1}`, type: 'success', duration: 2000 });
  });

  // Entradas inválidas no deben romper el render del host de toasts.
  it('ignora mensajes vacíos y normaliza tipos desconocidos', () => {
    // Devuelve null en lugar de encolar mensajes vacíos.
    expect(useUiStore.getState().showToast({ message: '' })).toBeNull();
    expect(useUiStore.getState().showToast({ message: '   ' })).toBeNull();

    useUiStore.getState().showToast({ message: 'Dato', type: 'inventado' });

    const [toast] = selectToasts(useUiStore.getState());
    // El tipo desconocido se normaliza al valor por defecto.
    expect(toast.type).toBe('info');
    expect(selectToasts(useUiStore.getState())).toHaveLength(1);
  });

  // Solo se retira el toast pedido; el resto sigue en cola.
  it('dismissToast retira solo el toast indicado', () => {
    const store = useUiStore.getState();
    const first = store.showToast({ message: 'Primero' });
    store.showToast({ message: 'Segundo' });

    useUiStore.getState().dismissToast(first);
    // Un id inexistente es un no-op, no una excepción.
    useUiStore.getState().dismissToast('id-inexistente');

    // Solo desaparece el retirado; el resto de la cola se mantiene.
    expect(selectToasts(useUiStore.getState()).map((t) => t.message)).toEqual(['Segundo']);
  });

  // Una duration no numérica cae al valor por defecto.
  it('normaliza una duration inválida al valor por defecto', () => {
    // Una duration 0 o NaN no es una duración admisible.
    useUiStore.getState().showToast({ message: 'Aviso', duration: 0 });
    useUiStore.getState().showToast({ message: 'Otro', duration: Number.NaN });

    const toasts = selectToasts(useUiStore.getState());
    expect(toasts.map((toast) => toast.duration)).toEqual([
      // Las dos entradas acaban en el valor por defecto.
      DEFAULT_TOAST_DURATION,
      DEFAULT_TOAST_DURATION,
    ]);
  });
});

describe('uiStore sidebar y modales', () => {
  // Acciones acotadas del cajón lateral.
  it('openSidebar y closeSidebar alternan el panel lateral', () => {
    // Estado de verdad del cajón: el componente solo lo leerá y lo alternará.
    useUiStore.getState().openSidebar();
    expect(selectSidebarOpen(useUiStore.getState())).toBe(true);

    useUiStore.getState().closeSidebar();
    // Y se cierra por la acción contraria.
    expect(selectSidebarOpen(useUiStore.getState())).toBe(false);
  });

  // Solo hay un modal activo: el nuevo sustituye al anterior.
  it('openModal fija el modal activo, lo sustituye y closeModal lo limpia', () => {
    useUiStore.getState().openModal('confirm');
    expect(selectActiveModal(useUiStore.getState())).toBe('confirm');

    // Al abrir otro se sustituye: solo hay un slot de modal.
    useUiStore.getState().openModal('issue-detail');
    expect(selectActiveModal(useUiStore.getState())).toBe('issue-detail');

    useUiStore.getState().closeModal();
    // closeModal vacía el slot sin importar qué hubiera dentro.
    expect(selectActiveModal(useUiStore.getState())).toBeNull();
  });

  // Un identificador vacío no debe abrir un modal sin nombre.
  it('ignora openModal sin identificador válido', () => {
    // Cadena en blanco: se ignora en lugar de abrir un modal sin nombre.
    useUiStore.getState().openModal('   ');
    expect(selectActiveModal(useUiStore.getState())).toBeNull();
  });

  // La interfaz es transitoria: nada se escribe en localStorage.
  it('no persiste nada en localStorage', () => {
    useUiStore.getState().showToast({ message: 'Aviso' });
    useUiStore.getState().openSidebar();
    useUiStore.getState().openModal('confirm');

    // Prueba global: ni toasts, ni sidebar ni modal se escriben en disco.
    expect(window.localStorage.length).toBe(0);
  });
});
