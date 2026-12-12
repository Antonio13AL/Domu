/**
 * Hook `useIssuesQuery`: estado en URL y consulta del listado de
 * incidencias.
 *
 * Centraliza todo lo que la vista no debe pintar: `page`, `limit`,
 * `search`, `status`, `priority`, `category` y `order` viven en
 * `useSearchParams` (la URL es la fuente de verdad), la búsqueda se
 * escribe en cada pulsación con `replace` pero la consulta espera
 * al debounce, y un deduplicador por clave evita tanto las
 * consultas intermedias mientras se teclea como los dobles envíos
 * cuando el debounce se vacía tras un «limpiar».
 *
 * @returns {Object} Parámetros actuales, estado de la consulta y
 *   mutadores (`page`/`limit`/filtros/búsqueda/limpiar) más `retry`.
 */
import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { getIssues } from "../../../api/issuesApi.js";
import { useApi } from "../../../hooks/useApi.jsx";
import { useDebounce } from "../../../hooks/useDebounce.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";

/** Tamaño de página por defecto mientras la URL no lo indique. */
const DEFAULT_LIMIT = 20;

/** Espera del debounce de búsqueda. */
const SEARCH_DEBOUNCE_MS = 300;

export function useIssuesQuery() {
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Number(searchParams.get("limit")) || DEFAULT_LIMIT);
  const search = searchParams.get("search") ?? "";
  const status = searchParams.get("status") ?? "";
  const priority = searchParams.get("priority") ?? "";
  const category = searchParams.get("category") ?? "";
  // Orden de la cola: la URL es la fuente de verdad (por defecto,
  // las más recientes primero, como en la referencia).
  const order = searchParams.get("order") === "asc" ? "asc" : "desc";
  const debouncedSearch = useDebounce(search, SEARCH_DEBOUNCE_MS);

  // Con la búsqueda vacía no se espera al debounce: «limpiar» debe
  // surtir efecto en la misma consulta (el texto tecleado sí espera).
  const effectiveSearch = search === "" ? "" : debouncedSearch;
  const filters = {
    search: effectiveSearch || undefined,
    status: status || undefined,
    priority: priority || undefined,
    category: category || undefined,
  };

  const fetchIssues = useCallback(
    (options, requestedPage, requestedLimit, requestFilters) =>
      getIssues(
        communityId,
        { page: requestedPage, limit: requestedLimit, ...requestFilters },
        options,
      ),
    [communityId],
  );
  const { data, loading, error, execute } = useApi(fetchIssues, {
    immediate: false,
  });

  // Deduplicador: solo consulta cuando cambia algo real (comunidad,
  // página, límite, texto efectivo o un filtro). Sin él, vaciar el
  // debounce tras «limpiar» dispararía una segunda consulta idéntica
  // y un filtro cambiado dentro de la ventana del debounce viajaría
  // con el texto anterior.
  const fetchKeyRef = useRef(null);
  // `true` mientras la consulta lanzada por el efecto siga en vuelo.
  const pendingRef = useRef(false);

  useEffect(() => {
    if (!communityId) return;
    const key = [
      communityId,
      page,
      limit,
      effectiveSearch,
      status,
      priority,
      category,
      order,
    ].join("|");
    if (fetchKeyRef.current === key) return;
    fetchKeyRef.current = key;
    pendingRef.current = true;
    execute(page, limit, {
      order,
      search: effectiveSearch || undefined,
      status: status || undefined,
      priority: priority || undefined,
      category: category || undefined,
    }).finally(() => {
      pendingRef.current = false;
    });
    return () => {
      // Si al limpiar el efecto la consulta sigue en vuelo, la
      // cancelación (p. ej. el doble montaje de StrictMode en
      // desarrollo) deja la clave obsoleta: el montaje siguiente debe
      // volver a consultar en lugar de quedarse en «Cargando…».
      if (pendingRef.current) fetchKeyRef.current = null;
    };
  }, [communityId, page, limit, effectiveSearch, status, priority, category, order, execute]);

  /**
   * Escribe en la URL conservando el resto de parámetros: `null` o
   * cadena vacía elimina la clave; `replace` evita una entrada de
   * historial por cada pulsación de búsqueda.
   */
  const updateParams = (patch, { replace = false } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });
    setSearchParams(next, { replace });
  };

  const retry = () => execute(page, limit, { ...filters, order });
  const goToPage = (nextPage) => updateParams({ page: nextPage });
  const changeLimit = (nextLimit) =>
    updateParams({ limit: nextLimit, page: 1 });
  const onSearchChange = (value) =>
    updateParams({ search: value, page: 1 }, { replace: true });
  const onFilterChange = (key, value) =>
    updateParams({ [key]: value, page: 1 });
  /** Invierte el orden de la cola y vuelve a la primera página. */
  const toggleOrder = () =>
    updateParams({ order: order === "desc" ? "asc" : "desc", page: 1 });
  const clearFilters = () =>
    updateParams({
      search: null,
      status: null,
      priority: null,
      category: null,
      page: 1,
    });

  return {
    communityId,
    page,
    limit,
    search,
    status,
    priority,
    category,
    order,
    data,
    loading,
    error,
    retry,
    goToPage,
    changeLimit,
    onSearchChange,
    onFilterChange,
    toggleOrder,
    clearFilters,
  };
}

export default useIssuesQuery;
