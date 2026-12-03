// =============================================================
// Tests unitarios de `src/middlewares/notFound.js` y
// `src/middlewares/errorHandler.js`.
// =============================================================
//
// Nivel: unitario — respuestas de 404 de ruta y traducción de
// errores al formato estándar `{ status, error: { code, message,
// details } }`, con res y next simulados (sin Express, sin MySQL).
// =============================================================

import { afterEach, describe, expect, it, vi } from "vitest";

import { errorHandler } from "../src/middlewares/errorHandler.js";
import { notFound } from "../src/middlewares/notFound.js";
import { AppError } from "../src/utils/AppError.js";

// `headersSent` permite simular que Express ya empezó a escribir
// la respuesta (caso límite del errorHandler).
/** res/next/req mínimos para invocar los middlewares a mano. */
function createMocks({ headersSent = false } = {}) {
  const res = {
    headersSent,
    status: vi.fn(),
    json: vi.fn(),
    setHeader: vi.fn(),
  };
  res.status.mockReturnValue(res);
  const req = { method: "GET", originalUrl: "/api/v1/ejemplo" };
  const next = vi.fn();
  return { req, res, next };
}

// Centraliza la invocación: devuelve statusCode y payload ya
// extraídos de los spies para no repetirlo en cada test.
/** Lanza `errorHandler` y devuelve la respuesta de res.status().json(). */
function runHandler(error, options) {
  const { req, res, next } = createMocks(options);
  errorHandler(error, req, res, next);
  const statusCode = res.status.mock.calls[0]?.[0];
  const payload = res.json.mock.calls[0]?.[0];
  return { res, next, statusCode, payload };
}

// Deshace los `spyOn(console, "error")` de los tests de 500:
// sin esto, el silencio persistiría en los tests siguientes.
afterEach(() => {
  vi.restoreAllMocks();
});

// Área: traducción de `AppError` (errores de negocio) al
// envelope estándar `{ status, error }`.
describe("errorHandler — errores de aplicación controlados", () => {
  // Rama VALIDATION_ERROR: es la única que sí envía `details`
  // útiles al cliente; `next` no se usa porque el propio
  // middleware responde.
  it("traduce un AppError VALIDATION_ERROR y emite sus details", () => {
    const error = AppError.validation("Datos inválidos.", { field: "title" });
    const { statusCode, payload, next } = runHandler(error);

    expect(statusCode).toBe(400);
    // Si llamara a `next`, el error seguiría de camino al manejador
    // siguiente en lugar de responder aquí.
    expect(next).not.toHaveBeenCalled();
    expect(payload).toEqual({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message: "Datos inválidos.",
        details: { field: "title" },
      },
    });
  });

  // `details` solo aporta en validación: en el resto debe ser
  // null para no filtrar datos internos del error.
  it("omite details (null) en cualquier código que no sea VALIDATION_ERROR", () => {
    const conflicto = runHandler(AppError.conflict("Duplicado."));
    expect(conflicto.statusCode).toBe(409);
    expect(conflicto.payload.error.details).toBeNull();

    const prohibido = runHandler(AppError.forbidden("Sin permisos."));
    expect(prohibido.statusCode).toBe(403);
    expect(prohibido.payload.error.code).toBe("FORBIDDEN");
    expect(prohibido.payload.error.details).toBeNull();
  });
});

// Área: traducción de los errno de mysql2 a códigos HTTP
// amigables y en español.
describe("errorHandler — errores de MySQL", () => {
  // errno 1062 → 409: el mensaje original de MySQL
  // ("Duplicate entry ... for key ...") expondría el valor
  // duplicado y el nombre de la clave única.
  it("ER_DUP_ENTRY se traduce a 409 CONFLICT con mensaje en español", () => {
    const mysqlError = Object.assign(new Error("Duplicate entry 'ana@x' for key 'uq_email'"), {
      code: "ER_DUP_ENTRY",
      errno: 1062,
    });
    const { statusCode, payload } = runHandler(mysqlError);

    expect(statusCode).toBe(409);
    expect(payload.error).toEqual({
      code: "CONFLICT",
      message: "Ya existe un registro con estos datos.",
      details: null,
    });
  });

  // errno 1451 → 409: el texto de mysql2 revelaría nombres de
  // tabla y columna; se sustituye por un mensaje controlado.
  it("las referencias circulares se traducen a 409 con mensaje controlado", () => {
    const error = Object.assign(new Error("Cannot delete or update a parent row"), {
      code: "ER_ROW_IS_REFERENCED_2",
      errno: 1451,
    });
    const { statusCode, payload } = runHandler(error);

    expect(statusCode).toBe(409);
    expect(payload.error.message).toBe(
      "No se puede eliminar el recurso porque está vinculado a otros registros.",
    );
  });
});

// Área: errores que produce el propio middleware de cuerpo o
// la conexión con la BD, con sus mensajes al cliente.
describe("errorHandler — errores de cuerpo y de conexión", () => {
  // body-parser marca el error con `type: entity.too.large` y se
  // traduce a 400 indicando el límite (1 MB).
  it("el cuerpo demasiado grande responde 400 con mensaje de tamaño", () => {
    const error = Object.assign(new Error("request entity too large"), {
      type: "entity.too.large",
    });
    const { statusCode, payload } = runHandler(error);

    expect(statusCode).toBe(400);
    expect(payload.error.code).toBe("VALIDATION_ERROR");
    expect(payload.error.message).toBe(
      "El cuerpo de la petición supera el tamaño máximo permitido (1 MB).",
    );
  });

  // Un SyntaxError con status < 500 es un problema del cuerpo,
  // no un fallo interno: 400 con mensaje de JSON.
  it("el JSON inválido responde 400 con mensaje de JSON", () => {
    const error = Object.assign(new SyntaxError("Unexpected token }"), { status: 400 });
    const { statusCode, payload } = runHandler(error);

    expect(statusCode).toBe(400);
    expect(payload.error.message).toBe("El cuerpo de la petición no contiene JSON válido.");
  });

  // ECONNREFUSED → 500 con mensaje genérico: el cliente no debe
  // ver que hay un problema de red hacia la BD.
  it("la pérdida de conexión con MySQL responde 500 sin exponer detalles técnicos", () => {
    // Silencia el log que el propio handler hace al registrar el
    // 500: si no, ensuciaría la salida del test.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:3306"), {
      code: "ECONNREFUSED",
    });
    const { statusCode, payload } = runHandler(error);

    expect(statusCode).toBe(500);
    expect(payload.error).toEqual({
      code: "INTERNAL_ERROR",
      message: "No hay conexión con la base de datos. Inténtelo de nuevo más tarde.",
      details: null,
    });
    // Trampa: ni el código de red ni la dirección del servidor
    // pueden aparecer en la respuesta.
    expect(JSON.stringify(payload)).not.toContain("ECONNREFUSED");
  });

  // Última red de seguridad: cualquier excepción imprevista
  // responde genérico y sin volcado de stack.
  it("cualquier error desconocido responde 500 con mensaje genérico", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { statusCode, payload } = runHandler(new Error("fallo interno con pila"));

    expect(statusCode).toBe(500);
    expect(payload.error).toEqual({
      code: "INTERNAL_ERROR",
      message: "Se ha producido un error interno. Inténtelo de nuevo más tarde.",
      details: null,
    });
    // Ni el mensaje original (aquí contiene «pila») se filtra.
    expect(JSON.stringify(payload)).not.toContain("pila");
  });
});

// Área: comportamiento cuando la respuesta ya está en curso.
describe("errorHandler — casos límite", () => {
  // Volver a escribir provocaría «headers already sent»: se
  // reenvía el error al manejador de Express en lugar de
  // responder de nuevo.
  it("si la respuesta ya empezó a emitirse, delega en next(error)", () => {
    const error = new Error("fallo tardío");
    const { res, next } = runHandler(error, { headersSent: true });

    expect(next).toHaveBeenCalledWith(error);
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});

// Área: 404 para rutas inexistentes, con el mismo envelope
// que el resto de errores.
describe("notFound", () => {
  // Mensaje fijo sin eco de la URL pedida: el cliente solo
  // necesita leer un envelope uniforme.
  it("responde 404 con el formato estándar y mensaje fijo", () => {
    const { req, res, next } = createMocks();

    notFound(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      status: "error",
      error: {
        code: "NOT_FOUND",
        message: "La ruta solicitada no existe.",
        details: null,
      },
    });
    expect(next).not.toHaveBeenCalled();
  });
});
