// =============================================================
// Tests unitarios de `src/utils/pagination.js`.
// =============================================================
//
// Nivel: unitario — validación centralizada de `page`, `limit`,
// `sort`, `order` y `search`. Los parámetros inválidos deben
// producir `AppError` 400, nunca valores coercidos fuera de rango.
// =============================================================

import { describe, expect, it } from "vitest";

import {
  buildPagination,
  parseListParams,
  parsePagination,
  parseSearch,
  parseSort,
  PAGINATION_LIMITS,
} from "../src/utils/pagination.js";
import { AppError } from "../src/utils/AppError.js";

// Devuelve el error capturado para poder asertar después sobre su mensaje;
// si `fn` no lanzara, el helper falla en lugar de dejar pasar el test.
/** Comprueba que `fn` lanza un `AppError` 400 con el código estándar. */
function expectValidation(fn) {
  expect(fn).toThrow(AppError);
  try {
    fn();
  } catch (error) {
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe("VALIDATION_ERROR");
    return error;
  }
  throw new Error("No se alcanzó esta línea: expectValidation falló.");
}

// Lista blanca de ejemplo: representa los campos por los que un listado
// permite ordenar desde la query.
const CAMPOS = ["created_at", "title"];

// page y limit llegan como string en la query: aquí se convierten o se
// rechazan con 400, nunca se coercen fuera de rango.
describe("pagination — parsePagination", () => {
  // Contrato de defaults: si cambiaran, todos los listados del backend
  // cambiarían de página o de tamaño por sí solos.
  it("aplica page=1, limit=20 y offset=0 cuando la query está vacía", () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 20, offset: 0 });
    expect(PAGINATION_LIMITS.defaultLimit).toBe(20);
    expect(PAGINATION_LIMITS.maxLimit).toBe(100);
  });

  // offset = (page - 1) * limit: con page=3 y limit=10 toca 20; un cálculo
  // distinto desplazaría el listado respecto a la base de datos.
  it("convierte los parámetros válidos y calcula el offset", () => {
    expect(parsePagination({ page: "3", limit: "10" })).toEqual({
      page: 3,
      limit: 10,
      offset: 20,
    });
    expect(parsePagination({}, { defaultLimit: 5 })).toEqual({
      page: 1,
      limit: 5,
      offset: 0,
    });
  });

  // Límite exacto: 100 pasa y 101 no; el literal «entre 1 y 100» es el que
  // pinta el frontend en el error.
  it("rechaza page/limit no enteros o fuera de rango con VALIDATION_ERROR", () => {
    expectValidation(() => parsePagination({ page: "abc" }));
    expectValidation(() => parsePagination({ page: "1.5" }));
    expectValidation(() => parsePagination({ page: "0" }));
    expectValidation(() => parsePagination({ limit: "0" }));
    const error = expectValidation(() => parsePagination({ limit: "101" }));
    expect(error.message).toContain("entre 1 y 100");
  });

  // `page[]=2` llega como array: Number() lo dejaría pasar o daría NaN en
  // silencio, así que se exige «valor único».
  it("rechaza arrays (page[]=2) en lugar de coercerlos", () => {
    const error = expectValidation(() => parsePagination({ page: ["2", "3"] }));
    expect(error.message).toContain("valor único");
  });
});

// Ordenación contra lista blanca: sin ella, cualquier columna (incluso
// password) podría ordenarse desde la query.
describe("pagination — parseSort", () => {
  // Valores por defecto y normalización: «DESC» baja a «desc» y, con
  // defaultOrder, el orden no depende de la query.
  it("aplica el campo por defecto y admite sort y order válidos", () => {
    expect(parseSort({}, { allowed: CAMPOS, defaultField: "created_at" })).toEqual({
      sort: "created_at",
      order: "asc",
    });
    expect(parseSort({ sort: "title", order: "DESC" }, { allowed: CAMPOS })).toEqual({
      sort: "title",
      order: "desc",
    });
    expect(parseSort({}, { allowed: CAMPOS, defaultOrder: "desc" })).toEqual({
      sort: null,
      order: "desc",
    });
    // Sin lista blanca es error de programación (TypeError), no 400.
    expect(() => parseSort({}, { allowed: [] })).toThrow(TypeError);
    expect(() => parseSort({}, {})).toThrow(TypeError);
  });

  // La lista blanca evita inyección por ORDER BY: el mensaje lista los
  // campos permitidos para poder corregir la petición.
  it("rechaza sort fuera de la lista blanca y order inválido", () => {
    const fuera = expectValidation(() =>
      parseSort({ sort: "password" }, { allowed: CAMPOS }),
    );
    expect(fuera.message).toContain("created_at, title");

    expectValidation(() => parseSort({ order: "sideways" }, { allowed: CAMPOS }));
    expectValidation(() => parseSort({ order: "asc" }, { allowed: CAMPOS })); // sin sort ni default
  });
});

// Búsqueda de texto centralizada: se recorta, se limita en longitud y se
// aplica junto a paginación y orden.
describe("pagination — parseSearch y parseListParams", () => {
  // Vacío o en blanco → null (no string vacío); más de 100 caracteres o
  // arrays se rechazan con 400.
  it("parseSearch normaliza, devuelve null si está vacío y limita la longitud", () => {
    expect(parseSearch({})).toBeNull();
    expect(parseSearch({ search: "   " })).toBeNull();
    expect(parseSearch({ search: "  ascensor  " })).toBe("ascensor");
    expectValidation(() => parseSearch({ search: "x".repeat(101) }));
    expectValidation(() => parseSearch({ search: ["a"] }));
  });

  // Los cinco parámetros conviven sin pisarse y con el offset ya calculado.
  it("parseListParams integra paginación, orden y búsqueda", () => {
    expect(
      parseListParams(
        { page: "2", limit: "5", sort: "title", order: "desc", search: " gota " },
        { allowed: CAMPOS },
      ),
    ).toEqual({
      page: 2,
      limit: 5,
      offset: 5,
      sort: "title",
      order: "desc",
      search: "gota",
    });
  });
});

// Respuesta de paginación para el cliente, montada a partir de un conteo
// total ya obtenido de la BD.
describe("pagination — buildPagination", () => {
  // Techo de división: 25/10 → 3 páginas; total 0 → 0 páginas (un listado
  // vacío no debe dividir entre cero ni fallar).
  it("calcula total_pages con techo y admite listados vacíos", () => {
    expect(buildPagination({ page: 1, limit: 10, total: 25 })).toEqual({
      page: 1,
      limit: 10,
      total: 25,
      total_pages: 3,
    });
    expect(buildPagination({ page: 1, limit: 10, total: 0 }).total_pages).toBe(0);
    expect(buildPagination({ page: 2, limit: 10, total: 20 }).total_pages).toBe(2);
  });

  // page o limit ya vienen validados por el caller: aquí un 0 o negativo es
  // bug interno, por eso TypeError y no AppError 400.
  it("valida sus entradas con TypeError (error de programación, no de usuario)", () => {
    expect(() => buildPagination({ page: 0, limit: 10, total: 5 })).toThrow(TypeError);
    expect(() => buildPagination({ page: 1, limit: 0, total: 5 })).toThrow(TypeError);
    expect(() => buildPagination({ page: 1, limit: 10, total: -1 })).toThrow(TypeError);
  });
});
