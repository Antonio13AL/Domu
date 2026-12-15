/**
 * Hook `useApi`: envoltorio genérico de llamadas asíncronas a la API.
 *
 * Expone `{ data, loading, error, execute, refetch, reset }` con:
 *
 *  - estados derivados de la última ejecución;
 *  - cancelación de la petición en curso al desmontar o al volver a
 *    ejecutar (mediante `AbortController`, propagando el `signal` a la función);
 *  - sin actualizaciones de estado tras el desmontar (tampoco si una
 *    respuesta antigua llega después que una nueva);
 *  - `refetch()` que repite los últimos argumentos usados.
 *
 * La función recibe primero un objeto de contexto `{ signal }` y después los
 * argumentos pasados a `execute(...)`; así encaja con los módulos de `src/api/`,
 * cuya firma es `fn(params, options)`:
 *
 * const { data, loading, error, execute } = useApi(
 *   (opts, page) => getIssues({ page }, opts),
 *   { immediate: true },
 * );
 *
 * Los errores se guardan en `error` y no se relanzan: las vistas deciden
 * cómo mostrarlos (`ErrorState`, `ApiError.code`, etc.).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Envuelve una función asíncrona de la API con estados de carga.
 *
 * @param {(context: {signal: AbortSignal}, ...args: any[]) => Promise<any>} fn
 * Función asíncrona; recibe `{ signal }` como primer argumento.
 * @param {Object} [options]
 * @param {boolean} [options.immediate=false] - Ejecuta en el primer montaje.
 * @param {any} [options.initialData=null] - Valor inicial de `data`.
 * @returns {{data: any, loading: boolean, error: Error|null,
 *   execute: (...args: any[]) => Promise<any>,
 *   refetch: () => Promise<any>,
 *   reset: () => void}}
 */
export function useApi(fn, options = {}) {
  const { immediate = false, initialData = null } = options;

  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /** `true` mientras el componente esté montado (se reactiva en cada montaje). */
  const mountedRef = useRef(true);
  /** Controlador de la petición en curso. */
  const controllerRef = useRef(null);
  /** Última función recibida (evita re-renderizados por identidad de `fn`). */
  const fnRef = useRef(fn);
  /** Últimos argumentos de `execute`, para `refetch`. */
  const argsRef = useRef([]);
  /** Marca si la ejecución inmediata ya salió en este montaje. */
  const startedRef = useRef(false);

  useEffect(() => {
    fnRef.current = fn;
  }, [fn]);

  // Cancelación al desmontar y marcado de no-montado. Cada montaje
  // rearmará la ejecución inmediata: en `StrictMode` (desarrollo) el
  // primer intento se cancela al remontar y, sin rearmarlo, la carga
  // se quedaría eterna en el esqueleto.
  useEffect(() => {
    mountedRef.current = true;
    startedRef.current = false;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
    };
  }, []);

  /**
   * Ejecuta la función, cancelando antes la petición anterior.
   *
   * @param {...any} args - Argumentos que se trasladan a `fn` (tras `{ signal }`).
   * @returns {Promise<any>} Resultado de `fn` o `undefined` si se canceló/falló.
   */
  const execute = useCallback(async (...args) => {
    argsRef.current = args;

    // Cancela la petición anterior: solo una en vuelo a la vez.
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    if (mountedRef.current) {
      setLoading(true);
      setError(null);
    }

    try {
      const result = await fnRef.current({ signal: controller.signal }, ...args);

      // Descarta respuestas obsoletas o llegadas tras el desmontar.
      if (mountedRef.current && controllerRef.current === controller) {
        setData(result);
        setLoading(false);
      }
      return result;
    } catch (err) {
      const aborted =
        controller.signal.aborted || err?.code === 'ABORTED' || err?.name === 'AbortError';

      // Una cancelación no es un error visible para la vista.
      if (aborted) return undefined;

      if (mountedRef.current && controllerRef.current === controller) {
        setError(err);
        setLoading(false);
      }
      return undefined;
    }
  }, []);

  /**
   * Repite la última ejecución con los mismos argumentos.
   *
   * @returns {Promise<any>} Resultado de `execute` con los últimos argumentos.
   */
  const refetch = useCallback(() => execute(...argsRef.current), [execute]);

  /**
   * Vuelve al estado inicial y cancela la petición en curso.
   */
  const reset = useCallback(() => {
    controllerRef.current?.abort();
    // Anula el controlador para que la respuesta pendiente (ya cancelada)
    // no pueda reescribir el estado tras el reset.
    controllerRef.current = null;
    setData(initialData);
    setLoading(false);
    setError(null);
  }, [initialData]);

  // Ejecución inmediata en el primer montaje (una por montaje: si el
  // montaje se cancela —StrictMode— el siguiente vuelve a lanzarla).
  useEffect(() => {
    if (immediate && !startedRef.current) {
      startedRef.current = true;
      execute();
    }
  }, [immediate, execute]);

  return { data, loading, error, execute, refetch, reset };
}

export default useApi;
