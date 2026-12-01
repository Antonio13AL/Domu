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
  it('arranca sin toasts y con el modal/sidebar cerrados', () => {
    const state = useUiStore.getState();

    expect(selectToasts(state)).toEqual([]);
    expect(selectSidebarOpen(state)).toBe(false);
    expect(selectActiveModal(state)).toBeNull();
  });

  it('showToast encola con tipo y duración por defecto y devuelve el id', () => {
    const id = useUiStore.getState().showToast({ message: 'Incidencia creada' });

    const [toast] = selectToasts(useUiStore.getState());
    expect(id).toBe(toast.id);
    expect(toast).toMatchObject({
      type: 'info',
      message: 'Incidencia creada',
      duration: DEFAULT_TOAST_DURATION,
    });
  });

  it('respeta tipo y duración propios y descarta los más antiguos al superar el límite', () => {
    const store = useUiStore.getState();

    for (let i = 1; i <= MAX_TOASTS + 1; i += 1) {
      store.showToast({ message: `Aviso ${i}`, type: 'success', duration: 2000 });
    }

    const toasts = selectToasts(useUiStore.getState());
    expect(toasts).toHaveLength(MAX_TOASTS);
    expect(toasts[0].message).toBe('Aviso 2');
    expect(toasts.at(-1)).toMatchObject({ message: `Aviso ${MAX_TOASTS + 1}`, type: 'success', duration: 2000 });
  });

  it('ignora mensajes vacíos y normaliza tipos desconocidos', () => {
    expect(useUiStore.getState().showToast({ message: '' })).toBeNull();
    expect(useUiStore.getState().showToast({ message: '   ' })).toBeNull();

    useUiStore.getState().showToast({ message: 'Dato', type: 'inventado' });

    const [toast] = selectToasts(useUiStore.getState());
    expect(toast.type).toBe('info');
    expect(selectToasts(useUiStore.getState())).toHaveLength(1);
  });

  it('dismissToast retira solo el toast indicado', () => {
    const store = useUiStore.getState();
    const first = store.showToast({ message: 'Primero' });
    store.showToast({ message: 'Segundo' });

    useUiStore.getState().dismissToast(first);
    useUiStore.getState().dismissToast('id-inexistente');

    expect(selectToasts(useUiStore.getState()).map((t) => t.message)).toEqual(['Segundo']);
  });

  it('normaliza una duration inválida al valor por defecto', () => {
    useUiStore.getState().showToast({ message: 'Aviso', duration: 0 });
    useUiStore.getState().showToast({ message: 'Otro', duration: Number.NaN });

    const toasts = selectToasts(useUiStore.getState());
    expect(toasts.map((toast) => toast.duration)).toEqual([
      DEFAULT_TOAST_DURATION,
      DEFAULT_TOAST_DURATION,
    ]);
  });
});

describe('uiStore sidebar y modales', () => {
  it('openSidebar y closeSidebar alternan el panel lateral', () => {
    useUiStore.getState().openSidebar();
    expect(selectSidebarOpen(useUiStore.getState())).toBe(true);

    useUiStore.getState().closeSidebar();
    expect(selectSidebarOpen(useUiStore.getState())).toBe(false);
  });

  it('openModal fija el modal activo, lo sustituye y closeModal lo limpia', () => {
    useUiStore.getState().openModal('confirm');
    expect(selectActiveModal(useUiStore.getState())).toBe('confirm');

    useUiStore.getState().openModal('issue-detail');
    expect(selectActiveModal(useUiStore.getState())).toBe('issue-detail');

    useUiStore.getState().closeModal();
    expect(selectActiveModal(useUiStore.getState())).toBeNull();
  });

  it('ignora openModal sin identificador válido', () => {
    useUiStore.getState().openModal('   ');
    expect(selectActiveModal(useUiStore.getState())).toBeNull();
  });

  it('no persiste nada en localStorage', () => {
    useUiStore.getState().showToast({ message: 'Aviso' });
    useUiStore.getState().openSidebar();
    useUiStore.getState().openModal('confirm');

    expect(window.localStorage.length).toBe(0);
  });
});
