/**
 * Hook `useIssuesQuery`: estado en URL y consulta del listado de
 * incidencias.
 *
 * Centraliza todo lo que la vista no debe pintar: `page`, `limit`,
 * `search`, `status`, `priority` y `category` viven en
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
    ].join("|");
    if (fetchKeyRef.current === key) return;
    fetchKeyRef.current = key;
    execute(page, limit, {
      search: effectiveSearch || undefined,
      status: status || undefined,
      priority: priority || undefined,
      category: category || undefined,
    });
  }, [communityId, page, limit, effectiveSearch, status, priority, category, execute]);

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

  const retry = () => execute(page, limit, filters);
  const goToPage = (nextPage) => updateParams({ page: nextPage });
  const changeLimit = (nextLimit) =>
    updateParams({ limit: nextLimit, page: 1 });
  const onSearchChange = (value) =>
    updateParams({ search: value, page: 1 }, { replace: true });
  const onFilterChange = (key, value) =>
    updateParams({ [key]: value, page: 1 });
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
    data,
    loading,
    error,
    retry,
    goToPage,
    changeLimit,
    onSearchChange,
    onFilterChange,
    clearFilters,
  };
}

export default useIssuesQuery;
