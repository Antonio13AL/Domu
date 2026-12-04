import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../src/hooks/useAuth.jsx';
import { useConfirm } from '../src/hooks/useConfirm.jsx';
import { useDebounce } from '../src/hooks/useDebounce.jsx';
import { useDocumentTitle } from '../src/hooks/useDocumentTitle.jsx';
import { useMediaQuery } from '../src/hooks/useMediaQuery.jsx';
import { usePagination } from '../src/hooks/usePagination.jsx';
import { useAuthStore } from '../src/stores/authStore.js';

/** Pruebas de hooks restantes del frontend. */

function resetAuthStore() {
  useAuthStore.setState({
    user: null,
    token: null,
    status: 'idle',
    error: null,
    isHydrating: false,
  });
}

// El reset va en `beforeEach`: así ocurre después de la limpieza automática
// de Testing Library y no genera avisos de `act(...)` fuera de contexto.
beforeEach(() => {
  resetAuthStore();
});

describe('useAuth', () => {
  // useAuth es un adaptador del store: lo que expone debe coincidir con su estado.
  it('Refleja la sesión y los helpers de rol del authStore', () => {
    resetAuthStore();
    const { result } = renderHook(() => useAuth());

    expect(result.current.isAuthenticated).toBe(false);

    act(() => {
      useAuthStore.setState({
        token: 'token-123',
        user: { id_user: 7, role: 'PRESIDENT' },
        status: 'authenticated',
      });
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.role).toBe('PRESIDENT');
    expect(result.current.hasRole('PRESIDENT')).toBe(true);
    expect(result.current.hasRole('NEIGHBOR')).toBe(false);
    expect(result.current.status).toBe('authenticated');
  });
});

describe('usePagination', () => {
  // Sin total cargado totalPages no puede ser 0 (evita la división por cero).
  it('Arranca con los valores iniciales y calcula totalPages', () => {
    const { result } = renderHook(() => usePagination(1, 10));

    expect(result.current).toMatchObject({ page: 1, limit: 10, total: 0, totalPages: 1 });
  });

  // change toca solo las claves indicadas y reset vuelve al estado inicial.
  it('Change actualiza de forma parcial y reset vuelve al inicio', () => {
    const { result } = renderHook(() => usePagination(2, 20));

    act(() => {
      result.current.change({ page: 3, total: 45 });
    });

    expect(result.current.page).toBe(3);
    expect(result.current.limit).toBe(20);
    expect(result.current.total).toBe(45);
    expect(result.current.totalPages).toBe(3);

    act(() => {
      result.current.setPage(0);
      result.current.setTotal(-5);
    });
    expect(result.current.page).toBe(1);
    expect(result.current.total).toBe(0);

    act(() => {
      result.current.reset();
    });
    expect(result.current).toMatchObject({ page: 2, limit: 20, total: 0 });
  });

  // Entradas corruptas (0, texto) no deben romper la paginación.
  it('SetLimit y setTotal sanean valores inválidos', () => {
    const { result } = renderHook(() => usePagination());

    act(() => {
      result.current.setLimit(0);
      result.current.setTotal('25');
    });

    expect(result.current.limit).toBe(1);
    expect(result.current.total).toBe(25);

    act(() => {
      result.current.change({ limit: 5 });
    });
    expect(result.current.limit).toBe(5);
    expect(result.current.totalPages).toBe(5);
  });
});

describe('useDebounce', () => {
  // El valor intermedio no debe alcanzar al valor debounced.
  it('Retarda la propagación del valor', async () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 30), {
      initialProps: { value: 'luz' },
    });

    expect(result.current).toBe('luz');

    rerender({ value: 'luz sala' });
    expect(result.current).toBe('luz');

    await waitFor(() => expect(result.current).toBe('luz sala'));
  });
});

describe('useDocumentTitle', () => {
  // El título se restaura al desmontar para no dejar textos obsoletos en la pestaña.
  it('Escribe el título con el sitio y lo restaura al desmontar', () => {
    document.title = 'Anterior';
    const { unmount } = renderHook(() => useDocumentTitle('Incidencias'));

    expect(document.title).toBe('Incidencias · Domu');

    unmount();
    expect(document.title).toBe('Anterior');
  });

  // Sin título la pestaña muestra el nombre del sitio, nunca una cadena vacía.
  it('Usa el título base del sitio cuando no hay título de vista', () => {
    document.title = 'Anterior';
    const { unmount } = renderHook(() => useDocumentTitle(''));

    expect(document.title).toBe('Domu');

    unmount();
    expect(document.title).toBe('Anterior');
  });
});

describe('useMediaQuery', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  // El listener propaga el nuevo estado de la consulta al componente.
  it('Refleja la consulta y reacciona a sus cambios', () => {
    const listeners = [];
    // Stub fiel al navegador: `matches` es un getter que refleja el estado
    // real de la consulta, igual que MediaQueryList.
    let currentMatches = false;
    window.matchMedia = vi.fn((query) => ({
      get matches() {
        return currentMatches;
      },
      media: query,
      addEventListener: (_type, listener) => listeners.push(listener),
      removeEventListener: (_type, listener) => {
        const index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
      },
    }));

    const { result, unmount } = renderHook(() => useMediaQuery('(max-width: 1023px)'));

    expect(result.current).toBe(false);
    expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 1023px)');

    act(() => {
      currentMatches = true;
      listeners.forEach((listener) => listener({ matches: true }));
    });
    expect(result.current).toBe(true);

    unmount();
    expect(listeners).toHaveLength(0);
  });

  // Un entorno sin matchMedia no debe reventar el render.
  it('Devuelve false cuando el entorno no soporta matchMedia', () => {
    delete window.matchMedia;

    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'));

    expect(result.current).toBe(false);
  });
});

describe('useConfirm', () => {
  // El diálogo resuelve una promesa booleana y se cierra al responder.
  it('Resuelve true al aceptar y false al descartar', async () => {
    const { result } = renderHook(() => useConfirm());
    expect(result.current.isOpen).toBe(false);

    let answer = null;
    act(() => {
      result.current.confirm('¿Eliminar la incidencia?').then((value) => {
        answer = value;
      });
    });

    expect(result.current.isOpen).toBe(true);
    expect(result.current.request.message).toBe('¿Eliminar la incidencia?');

    await act(async () => {
      result.current.accept();
    });
    expect(answer).toBe(true);
    expect(result.current.isOpen).toBe(false);

    act(() => {
      result.current.confirm('¿Cancelar los cambios?').then((value) => {
        answer = value;
      });
    });

    await act(async () => {
      result.current.dismiss();
    });
    expect(answer).toBe(false);
    expect(result.current.isOpen).toBe(false);
  });

  // Solo puede haber una confirmación pendiente: la anterior cierra en false.
  it('Una nueva petición cancela la anterior con false', async () => {
    const { result } = renderHook(() => useConfirm());

    let first = null;
    let second = null;
    act(() => {
      result.current.confirm('Primera').then((value) => {
        first = value;
      });
    });
    act(() => {
      result.current.confirm('Segunda').then((value) => {
        second = value;
      });
    });

    await act(async () => {});
    expect(first).toBe(false);
    expect(result.current.request.message).toBe('Segunda');

    await act(async () => {
      result.current.accept();
    });
    expect(second).toBe(true);
  });
});
