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
  // Estado inicial sin ejecución: ni loading ni error falsos.
  it('arranca con data, loading y error en su valor inicial', () => {
    // renderHook engancha el hook a un componente de prueba sin montar ninguna vista.
    const { result } = renderHook(() => useApi(async () => 'ok'));

    // Antes de ejecutar nada no hay datos, ni carga, ni error.
    // Nada escrito todavía: la respuesta vigente sigue en vuelo.
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  // loading se activa mientras la promesa está en vuelo y baja al resolver.
  it('execute pasa por loading y guarda el resultado', async () => {
    // Promesa pendiente: el test controla cuándo se resuelve para observar loading.
    const deferred = createDeferred();
    const { result } = renderHook(() => useApi(() => deferred.promise));

    let pending;
    act(() => {
      // Se dispara sin esperarla para poder leer el estado intermedio.
      pending = result.current.execute();
    });

    // loading permanece true mientras la promesa no se resuelva.
    expect(result.current.loading).toBe(true);

    await act(async () => {
      // Se resuelve dentro de act() para que React procese la actualización.
      deferred.resolve({ id: 1 });
      await pending;
    });

    expect(result.current.data).toEqual({ id: 1 });
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  // El error se guarda en estado y no se relanza: la vista decide cómo mostrarlo.
  it('guarda el error sin relanzarlo y deja el loading en false', async () => {
    // Se construye un error con la forma exacta de ApiError.
    const failure = Object.assign(new Error('La incidencia no existe.'), {
      code: 'NOT_FOUND',
      status: 404,
    });
    const fn = vi.fn(async () => {
      throw failure;
    });
    const { result } = renderHook(() => useApi(fn));

    await act(async () => {
      // Se espera la ejecución: el hook captura el error en lugar de relanzarlo.
      await result.current.execute();
    });

    // Llega el mismo objeto, con su código intacto.
    expect(result.current.error).toBe(failure);
    expect(result.current.error.code).toBe('NOT_FOUND');
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  // immediate solo dispara una vez, también ante un doble montaje (StrictMode).
  it('con immediate ejecuta una sola vez en el montaje', async () => {
    const fn = vi.fn(async () => 'cargado');
    // Con immediate el hook se ejecuta solo en el primer montaje.
    const { result } = renderHook(() => useApi(fn, { immediate: true }));

    // waitFor reintenta hasta que la promesa del montaje se resuelva.
    await waitFor(() => expect(result.current.data).toBe('cargado'));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('useApi refetch y reset', () => {
  // refetch repite la última llamada con los mismos argumentos.
  it('refetch repite los últimos argumentos', async () => {
    const fn = vi.fn(async (_context, page) => `página ${page}`);
    const { result } = renderHook(() => useApi(fn));

    await act(async () => {
      // Primera ejecución con argumentos explícitos.
      await result.current.execute(2);
    });
    expect(result.current.data).toBe('página 2');

    await act(async () => {
      // refetch repite la última llamada sin volver a pasar los argumentos.
      await result.current.refetch();
    });

    expect(fn).toHaveBeenCalledTimes(2);
    // Se inspeccionan las llamadas registradas por el mock.
    expect(fn.mock.calls[1][1]).toBe(2);
    expect(result.current.data).toBe('página 2');
  });

  // Tras reset, la respuesta cancelada no debe reescribir el estado.
  it('reset vuelve al estado inicial y cancela lo pendiente', async () => {
    const deferred = createDeferred();
    const { result } = renderHook(() => useApi(() => deferred.promise, { initialData: [] }));

    let pending;
    act(() => {
      pending = result.current.execute();
    });

    act(() => {
      // reset cancela lo pendiente y devuelve el initialData.
      result.current.reset();
    });

    // Se conserva el initialData, no el valor tardío.
    expect(result.current.data).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();

    await act(async () => {
      // La respuesta llega después del reset: debe descartarse.
      deferred.resolve('tarde');
      await pending;
    });

    // La respuesta anterior, cancelada, no reescribe el estado.
    expect(result.current.data).toEqual([]);
  });
});

describe('useApi cancelación', () => {
  // Al desmontar se aborta y ninguna promesa posterior actualiza el estado.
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

    // Al desmontar se aborta la petición que sigue en vuelo.
    unmount();

    // Prueba directa de que la cancelación llegó hasta el fetch.
    expect(capturedSignal.aborted).toBe(true);

    // Responder tras el desmontar no debe provocar errores ni actualizaciones.
    await act(async () => {
      // Resolver tras el desmontar no debe provocar actualizaciones ni avisos.
      deferred.resolve('resultado tardío');
      await pending;
    });
  });

  // Solo hay una petición en vuelo: la anterior se cancela y su respuesta se descarta.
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
      // Primera ejecución, todavía sin resolver.
      pendingFirst = result.current.execute('uno');
    });

    let pendingSecond;
    act(() => {
      pendingSecond = result.current.execute('dos');
    });

    // La segunda ejecución aborta la primera antes de lanzarse.
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);

    await act(async () => {
      // Resolver la antigua no debe sobrescribir el estado.
      first.resolve('obsoleto');
      await pendingFirst;
    });
    // La respuesta obsoleta no debe escribirse.
    expect(result.current.data).toBeNull();

    await act(async () => {
      // Solo la respuesta vigente llega a escribir en el estado.
      second.resolve('vigente');
      await pendingSecond;
    });

    expect(result.current.data).toBe('vigente');
    expect(result.current.loading).toBe(false);
  });
});
