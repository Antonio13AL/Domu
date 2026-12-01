import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useApi } from '../src/hooks/useApi.jsx';

/** Pruebas de estados, refetch y cancelación del hook useApi. */

/** Crea una promesa cuyo control queda en manos del test. */
function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useApi estados', () => {
  it('arranca con data, loading y error en su valor inicial', () => {
    const { result } = renderHook(() => useApi(async () => 'ok'));

    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('execute pasa por loading y guarda el resultado', async () => {
    const deferred = createDeferred();
    const { result } = renderHook(() => useApi(() => deferred.promise));

    let pending;
    act(() => {
      pending = result.current.execute();
    });

    expect(result.current.loading).toBe(true);

    await act(async () => {
      deferred.resolve({ id: 1 });
      await pending;
    });

    expect(result.current.data).toEqual({ id: 1 });
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('guarda el error sin relanzarlo y deja el loading en false', async () => {
    const failure = Object.assign(new Error('La incidencia no existe.'), {
      code: 'NOT_FOUND',
      status: 404,
    });
    const fn = vi.fn(async () => {
      throw failure;
    });
    const { result } = renderHook(() => useApi(fn));

    await act(async () => {
      await result.current.execute();
    });

    expect(result.current.error).toBe(failure);
    expect(result.current.error.code).toBe('NOT_FOUND');
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('con immediate ejecuta una sola vez en el montaje', async () => {
    const fn = vi.fn(async () => 'cargado');
    const { result } = renderHook(() => useApi(fn, { immediate: true }));

    await waitFor(() => expect(result.current.data).toBe('cargado'));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('useApi refetch y reset', () => {
  it('refetch repite los últimos argumentos', async () => {
    const fn = vi.fn(async (_context, page) => `página ${page}`);
    const { result } = renderHook(() => useApi(fn));

    await act(async () => {
      await result.current.execute(2);
    });
    expect(result.current.data).toBe('página 2');

    await act(async () => {
      await result.current.refetch();
    });

    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn.mock.calls[1][1]).toBe(2);
    expect(result.current.data).toBe('página 2');
  });

  it('reset vuelve al estado inicial y cancela lo pendiente', async () => {
    const deferred = createDeferred();
    const { result } = renderHook(() => useApi(() => deferred.promise, { initialData: [] }));

    let pending;
    act(() => {
      pending = result.current.execute();
    });

    act(() => {
      result.current.reset();
    });

    expect(result.current.data).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();

    await act(async () => {
      deferred.resolve('tarde');
      await pending;
    });

    // La respuesta anterior, cancelada, no reescribe el estado.
    expect(result.current.data).toEqual([]);
  });
});

describe('useApi cancelación', () => {
  it('aborta la petición al desmontar y no actualiza el estado después', async () => {
    const deferred = createDeferred();
    let capturedSignal = null;
    const fn = ({ signal }) => {
      capturedSignal = signal;
      return deferred.promise;
    };

    const { result, unmount } = renderHook(() => useApi(fn));

    let pending;
    act(() => {
      pending = result.current.execute();
    });

    unmount();

    expect(capturedSignal.aborted).toBe(true);

    // Responder tras el desmontar no debe provocar errores ni actualizaciones.
    await act(async () => {
      deferred.resolve('resultado tardío');
      await pending;
    });
  });

  it('cancela la petición anterior cuando se ejecuta de nuevo', async () => {
    const first = createDeferred();
    const second = createDeferred();
    const signals = [];
    const fn = vi.fn(({ signal }) => {
      signals.push(signal);
      return signals.length === 1 ? first.promise : second.promise;
    });

    const { result } = renderHook(() => useApi(fn));

    let pendingFirst;
    act(() => {
      pendingFirst = result.current.execute('uno');
    });

    let pendingSecond;
    act(() => {
      pendingSecond = result.current.execute('dos');
    });

    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);

    await act(async () => {
      first.resolve('obsoleto');
      await pendingFirst;
    });
    // La respuesta obsoleta no debe escribirse.
    expect(result.current.data).toBeNull();

    await act(async () => {
      second.resolve('vigente');
      await pendingSecond;
    });

    expect(result.current.data).toBe('vigente');
    expect(result.current.loading).toBe(false);
  });
});
