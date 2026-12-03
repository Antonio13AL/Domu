// =============================================================
// Tests unitarios de `src/utils/AppError.js`.
// =============================================================
//
// Nivel: unitario — sin Express, sin MySQL: solo la clase de error
// controlado, sus códigos congelados y las fábricas estáticas que
// usan los servicios.
// =============================================================

import { describe, expect, it } from "vitest";

import { AppError, ErrorCodes } from "../src/utils/AppError.js";

// Los códigos son contrato público con los clientes: se congelan para que
// ningún módulo pueda redefinirlos en runtime.
describe("AppError — ErrorCodes", () => {
  // Exactamente ocho valores: si apareciera un noveno o desapareciera uno,
  // el contrato de errores de la API estaría roto.
  it("está congelado y contiene exactamente los ocho códigos admitidos", () => {
    expect(Object.isFrozen(ErrorCodes)).toBe(true);
    expect(Object.values(ErrorCodes).sort()).toEqual(
      [
        "CONFLICT",
        "FORBIDDEN",
        "INTERNAL_ERROR",
        "NOT_FOUND",
        "RATE_LIMITED",
        "SERVICE_UNAVAILABLE",
        "UNAUTHORIZED",
        "VALIDATION_ERROR",
      ].sort(),
    );
  });
});

// El constructor es la puerta de entrada única: valida mensaje, rango del
// status HTTP y pertenencia del código a ErrorCodes antes de crear nada.
describe("AppError — constructor", () => {
  // Debe seguir siendo una Error estándar: si no lo fuera, Express la
  // trataría como error genérico y se perdería el stack trace útil.
  it("construye una instancia de Error con statusCode, code y details", () => {
    const error = new AppError("Fallo controlado.", {
      statusCode: 404,
      code: "NOT_FOUND",
      details: { field: "id" },
    });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("AppError");
    expect(error.message).toBe("Fallo controlado.");
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe("NOT_FOUND");
    expect(error.details).toEqual({ field: "id" });
  });

  // Mensaje vacío o no string se descarta con TypeError (bug nuestro), no
  // con AppError, para no responder 400 por un error de programación.
  it("rechaza un mensaje vacío o no string con TypeError", () => {
    expect(() => new AppError("", { statusCode: 400, code: "VALIDATION_ERROR" })).toThrow(TypeError);
    expect(() => new AppError(null, { statusCode: 400, code: "VALIDATION_ERROR" })).toThrow(
      TypeError,
    );
  });

  // 399, 600 y 400.5 no son status HTTP emitibles: el rango 400-599 es
  // fijo y un status no entero rompería la línea de respuesta.
  it("rechaza un statusCode fuera del rango 400-599 o no entero", () => {
    expect(
      () => new AppError("msg", { statusCode: 399, code: "VALIDATION_ERROR" }),
    ).toThrow(TypeError);
    expect(
      () => new AppError("msg", { statusCode: 600, code: "VALIDATION_ERROR" }),
    ).toThrow(TypeError);
    expect(
      () => new AppError("msg", { statusCode: 400.5, code: "VALIDATION_ERROR" }),
    ).toThrow(TypeError);
  });

  // Código inventado: se espera el literal «no permitido» del modelo para
  // que el fallo sea reconocible al depurar.
  it("rechaza un código que no pertenece a ErrorCodes", () => {
    expect(() => new AppError("msg", { statusCode: 400, code: "OTRO_CODIGO" })).toThrow(
      /no permitido/,
    );
  });
});

// Cada fábrica fija su pareja statusCode/code: si alguna se desincronizara,
// un 404 saldría con otro código y el cliente interpretaría mal la causa.
describe("AppError — fábricas estáticas", () => {
  // Tabla con los ocho códigos: garantiza que fábricas y ErrorCodes no diverjan.
  it("cada fábrica produce su statusCode y code correctos", () => {
    const casos = [
      [AppError.validation("m"), 400, "VALIDATION_ERROR"],
      [AppError.unauthorized(), 401, "UNAUTHORIZED"],
      [AppError.forbidden(), 403, "FORBIDDEN"],
      [AppError.notFound(), 404, "NOT_FOUND"],
      [AppError.conflict(), 409, "CONFLICT"],
      [AppError.rateLimited(), 429, "RATE_LIMITED"],
      [AppError.internal(), 500, "INTERNAL_ERROR"],
      [AppError.serviceUnavailable(), 503, "SERVICE_UNAVAILABLE"],
    ];

    for (const [error, statusCode, code] of casos) {
      expect(error).toBeInstanceOf(AppError);
      expect(error.statusCode).toBe(statusCode);
      expect(error.code).toBe(code);
    }
  });

  // Solo la validación necesita detallar el campo erróneo; el resto arranca
  // en null para no filtrar información interna en la respuesta.
  it("solo `validation` conserva details; el resto arranca con details = null", () => {
    expect(AppError.validation("m", { field: "title" }).details).toEqual({ field: "title" });
    expect(AppError.validation("m").details).toBeNull();
    expect(AppError.unauthorized().details).toBeNull();
    expect(AppError.conflict().details).toBeNull();
    expect(AppError.internal().details).toBeNull();
  });

  // Mensajes literales: los tests de integración y el frontend los comparan
  // tal cual, así que un retoque de redacción los rompería aquí.
  it("los mensajes por defecto están en español y son genéricos", () => {
    expect(AppError.unauthorized().message).toBe(
      "Debe autenticarse para acceder a este recurso.",
    );
    expect(AppError.notFound().message).toBe("El recurso solicitado no existe.");
    expect(AppError.rateLimited().message).toBe(
      "Demasiadas peticiones. Inténtelo de nuevo más tarde.",
    );
  });
});
