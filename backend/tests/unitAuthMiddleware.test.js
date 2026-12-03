// =============================================================
// Tests unitarios de `src/middlewares/auth.js`.
// =============================================================
//
// Nivel: unitario — se invoca el middleware directamente con req,
// res y next simulados (sin Express, sin MySQL). Solo se ejercitan
// los caminos que fallan ANTES de tocar la base de datos (cabecera
// ausente o mal formada) y la lista blanca de `authorizeRoles`.
// =============================================================

import { describe, expect, it, vi } from "vitest";

import { authenticateToken, authorizeRoles } from "../src/middlewares/auth.js";
import { AppError } from "../src/utils/AppError.js";

// `next` es un spy porque estos caminos delegan el fallo en next(err):
// quien responde es el error handler, así que lo que se comprueba es el
// AppError recibido y las cabeceras que el propio middleware fija.
/** req/res/next mínimos para invocar un middleware a mano. */
function createMocks(overrides = {}) {
  const req = { headers: {}, ...overrides.req };
  const res = {
    headersSent: false,
    setHeader: vi.fn(),
    status: vi.fn(),
    json: vi.fn(),
    ...overrides.res,
  };
  const next = vi.fn();
  return { req, res, next };
}

// La configuración de roles se valida al construir (TypeError) y no en
// cada petición: una lista mal montada debe romper el arranque.
describe("auth — authorizeRoles (fábrica)", () => {
  // Lista vacía, no array o roles que no existen en el dominio (ADMIN,
  // OTRO): todo eso es bug de configuración, no un 403 en producción.
  it("rechaza listas vacías, no arrays y roles inexistentes con TypeError", () => {
    expect(() => authorizeRoles()).toThrow(TypeError);
    expect(() => authorizeRoles([])).toThrow(TypeError);
    expect(() => authorizeRoles("PRESIDENT")).toThrow(TypeError);
    expect(() => authorizeRoles(["ADMIN"])).toThrow(TypeError);
    expect(() => authorizeRoles(["NEIGHBOR", "OTRO"])).toThrow(TypeError);
    // Al menos una lista válida devuelve un middleware funcional.
    expect(typeof authorizeRoles(["PRESIDENT"])).toBe("function");
  });
});

// Camino de autorización: exige req.user (authenticateToken previo) y
// compara el rol contra la lista blanca.
describe("auth — authorizeRoles (middleware)", () => {
  // Sin req.user no hay identidad que comparar: 401, no 403 — si fuera
  // 403 el cliente reintentaría login sin motivo.
  it("devuelve 401 UNAUTHORIZED si no se autenticó antes (req.user ausente)", async () => {
    const { req, res, next } = createMocks();
    const middleware = authorizeRoles(["PRESIDENT"]);

    await middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(AppError);
    expect(error.statusCode).toBe(401);
    expect(error.code).toBe("UNAUTHORIZED");
  });

  // Identificado pero sin rol: 403 con mensaje literal; un 401 aquí haría
  // al cliente reautenticarse en bucle.
  it("devuelve 403 FORBIDDEN cuando el rol no está en la lista blanca", async () => {
    const { req, res, next } = createMocks({ req: { user: { id: 1, role: "NEIGHBOR" } } });
    const middleware = authorizeRoles(["PRESIDENT"]);

    await middleware(req, res, next);

    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(AppError);
    expect(error.statusCode).toBe(403);
    expect(error.code).toBe("FORBIDDEN");
    expect(error.message).toBe("No tiene permisos para realizar esta operación.");
  });

  // Rol permitido → next() sin argumento: si se pasara un valor, Express
  // lo trataría como error.
  it("adelanta con next() sin error cuando el rol está permitido", async () => {
    const { req, res, next } = createMocks({ req: { user: { id: 1, role: "PRESIDENT" } } });
    const middleware = authorizeRoles(["NEIGHBOR", "PRESIDENT"]);

    await middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeUndefined();
  });
});

// Verificación de la cabecera Authorization ANTES de tocar la BD: solo
// presencia y formato del token.
describe("auth — authenticateToken", () => {
  // El estándar pide WWW-Authenticate en el 401: sin esa cabecera el
  // cliente no sabe que debe mandar «Bearer»; además req.user no se fija
  // a medias.
  it("responde 401 y añade WWW-Authenticate si falta la cabecera Authorization", async () => {
    const { req, res, next } = createMocks(); // sin cabeceras

    await authenticateToken(req, res, next);

    expect(res.setHeader).toHaveBeenCalledWith("WWW-Authenticate", "Bearer");
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(AppError);
    expect(error.statusCode).toBe(401);
    expect(error.code).toBe("UNAUTHORIZED");
    expect(error.message).toBe("Falta la cabecera Authorization.");
    expect(req.user).toBeUndefined();
  });

  // Basic, «Bearer» sin token y «Token»: todas producen el mismo 401 con
  // su literal, y el header se comprueba en la última respuesta del bucle.
  it("rechaza cabeceras que no son un token Bearer válido", async () => {
    let lastRes;
    for (const authorization of ["Basic dXNlcjpwYXNz", "Bearer", "Bearer ", "Token abc"]) {
      const { req, res, next } = createMocks({ req: { headers: { authorization } } });
      lastRes = res;

      await authenticateToken(req, res, next);

      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(AppError);
      expect(error.statusCode).toBe(401);
      expect(error.code).toBe("UNAUTHORIZED");
      expect(error.message).toBe(
        "La cabecera Authorization debe contener un token Bearer.",
      );
      expect(req.user).toBeUndefined();
    }
    expect(lastRes.setHeader).toHaveBeenCalledWith("WWW-Authenticate", "Bearer");
  });

  // Con `headersSent` no se fija la cabecera (setHeader lanzaría con las
  // cabeceras ya enviadas) y aún así el error se delega en next(err).
  it("no fija WWW-Authenticate cuando el fallo no es un AppError 401", async () => {
    const { req, res, next } = createMocks();
    // Simula el caso en el que Express ya envió cabeceras.
    res.headersSent = true;

    await authenticateToken(req, res, next);

    expect(res.setHeader).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(AppError);
  });
});
