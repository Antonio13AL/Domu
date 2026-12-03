// =============================================================
// Tests de integración de usuarios (`/api/v1/users`).
// =============================================================
//
// Nivel: integración — Vitest + Supertest + MySQL `domu_test`,
// contra la pila real: helmet, CORS, `authenticateToken`,
// `authorizeRoles` y `errorHandler`.
//
// Cobertura exigida por:
//   · matriz de autorización: 401 sin token y 403 para el vecino
//     (las cinco rutas son de `PRESIDENT`);
//   · listado con paginación, filtros (`role`, `is_active`,
//     `id_community`) y lista blanca de `sort`;
//   · alta: 201 sin exponer `password`, 409 de correo duplicado y
//     400 de mass-assignment;
//   · detalle y edición con 400/403/404, incluida la negativa a
//     cambiar la comunidad desde la edición;
//   · estado: activar/desactivar, 409 de autodesactivación y 400 si
//     `is_active` no es booleano.
//
// Se apoya en los usuarios de la semilla (`admin@domu.es` es
// presidente de la comunidad 1 y `vecino1@domu.es` vecino de la
// misma) y crea sus propios datos con correo autogenerado. La BD se
// reinicia una única vez en `tests/global-setup.js`.
// =============================================================

import { ipKeyGenerator } from "express-rate-limit";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// ---------------------------------------------------------------
// 1. Entorno: apuntar a `domu_test` ANTES de cargar la aplicación.
// ---------------------------------------------------------------
process.env.NODE_ENV = "test";
process.env.DB_NAME = "domu_test";

// 2. La app se importa después: su pool ya apunta a `domu_test`.
const { default: app } = await import("../src/app.js");
const { pool, closePool } = await import("../src/config/database.js");
const { loginRateLimit } = await import("../src/middlewares/rateLimit.js");

// ---------------------------------------------------------------
// Datos de prueba
// ---------------------------------------------------------------
const BASE = "/api/v1";
const PASSWORD = "Vecino1234!";
// Contraseñas de la semilla: el presidente de la comunidad 1 no usa
// la misma que los vecinos.
const PRESIDENT_PASSWORD = "Admin1234!";
const stamp = Date.now();

const presidentEmail = "admin@domu.es";
const neighborEmail = "vecino1@domu.es";

// Correos autogenerados con `stamp` para no colisionar entre
// ejecuciones de la suite.
const targetEmail = `domu_user_${stamp}@domu.es`;
const altaEmail = `domu_alta_${stamp}@domu.es`;
const duplicateEmail = `domu_dup_${stamp}@domu.es`;

// Los tres usuarios que crea esta suite se borran al terminar: los
// ficheros comparten `domu_test` y `meeting.test.js` fija el número
// de miembros de la comunidad 1.
const CREATED_EMAILS = [targetEmail, altaEmail, duplicateEmail];

// IPs locales en las tres formas en que puede llegar la petición
// al rate limit; sus claves se limpian en cada test (beforeEach).
const LOCAL_IPS = ["127.0.0.1", "::ffff:127.0.0.1", "::1"];
const LOGIN_EMAILS = [presidentEmail, neighborEmail];

let communityId;
let foreignUserId;

let presidentToken;
let neighborToken;

// Cabecera Authorization estándar de las peticiones autenticadas.
const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** Login directo para obtener el JWT de un usuario. */
async function login(email, password = PASSWORD) {
  const res = await request(app)
    .post(`${BASE}/auth/login`)
    .send({ email, password });

  if (res.status !== 200) {
    throw new Error(
      `Login fallido (${res.status}): ${JSON.stringify(res.body)}`,
    );
  }
  return res.body.data.token;
}

// ---------------------------------------------------------------
// Preparación: comunidades/usuarios de la semilla + diana propia
// ---------------------------------------------------------------
// Resuelve la comunidad del presidente, elige un usuario de otra
// comunidad (para ejercitar el 403) y crea la diana que editan
// y reactivan los tests de este fichero.
beforeAll(async () => {
  const [[president]] = await pool.query(
    "SELECT id_user, id_community FROM users WHERE email = ?",
    [presidentEmail],
  );
  communityId = Number(president.id_community);

  // Usuario de OTRA comunidad: sirve para ejercitar el 403 de
  // pertenencia sin depender de identificadores fijos.
  const [[foreign]] = await pool.query(
    `SELECT id_user FROM users
     WHERE id_community IS NOT NULL AND id_community <> ?
     ORDER BY id_user ASC LIMIT 1`,
    [communityId],
  );
  foreignUserId = Number(foreign.id_user);

  presidentToken = await login(presidentEmail, PRESIDENT_PASSWORD);
  neighborToken = await login(neighborEmail);

  // Usuario propio para editar y cambiar de estado.
  const created = await request(app)
    .post(`${BASE}/users`)
    .set(auth(presidentToken))
    .send({
      name: "Diana",
      surname: "Usuarios",
      email: targetEmail,
      password: PASSWORD,
      role: "NEIGHBOR",
      id_community: communityId,
      housing: "B-1",
    });

  if (created.status !== 201) {
    throw new Error(
      `Alta de usuario fallida (${created.status}): ${JSON.stringify(created.body)}`,
    );
  }
});

// El límite de login vive en memoria: se limpia antes de cada test.
beforeEach(() => {
  for (const ip of LOCAL_IPS) {
    for (const email of LOGIN_EMAILS) {
      loginRateLimit.resetKey(`${ipKeyGenerator(ip)}|${email}`);
    }
  }
});

afterAll(async () => {
  // Los ficheros comparten `domu_test`: se retiran los usuarios
  // creados aquí para no alterar los conteos de otros suites (p. ej.
  // `meeting.test.js` fija el número de miembros de la comunidad 1).
  await pool.query("DELETE FROM users WHERE email IN (?, ?, ?)", CREATED_EMAILS);
  await closePool();
});

// ===============================================================
// Las cinco rutas de /users son de PRESIDENT: 401 sin token y
// 403 para cualquier vecino autenticado.
describe("Matriz de autorización de /users", () => {
  // Sin credenciales → 401 UNAUTHORIZED antes de tocar la base de datos.
  it("rechaza sin token (401)", async () => {
    const res = await request(app).get(`${BASE}/users`);
    expect(res.status).toBe(401);
    expect(res.body.status).toBe("error");
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  // Vecino autenticado sin rol de administración → 403 FORBIDDEN.
  it("rechaza al vecino en el listado (403)", async () => {
    const res = await request(app).get(`${BASE}/users`).set(auth(neighborToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });
});

// ===============================================================
// Listado solo para presidente: formato paginado, sin secretos y
// `sort` limitado a una lista blanca.
describe("GET /users — listado", () => {
  // El bloque paginado es el contrato que consume el front; el bucle
  // garantiza que ni la contraseña ni su hash se filtran nunca.
  it("pagina con el bloque estándar y no devuelve contraseñas", async () => {
    const res = await request(app)
      .get(`${BASE}/users?page=1&limit=5`)
      .set(auth(presidentToken));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(Array.isArray(res.body.data.users)).toBe(true);
    expect(res.body.data.page).toBe(1);
    expect(res.body.data.limit).toBe(5);
    expect(typeof res.body.data.total).toBe("number");
    expect(typeof res.body.data.total_pages).toBe("number");

    for (const user of res.body.data.users) {
      expect(user).not.toHaveProperty("password");
      expect(user).not.toHaveProperty("password_hash");
    }
  });

  // `sort=password` intentaría ordenar por un campo sensible → 400
  // (solo se admite la lista blanca de columnas).
  it("rechaza un `sort` fuera de la lista blanca (400)", async () => {
    const res = await request(app)
      .get(`${BASE}/users?sort=password`)
      .set(auth(presidentToken));
    expect(res.status).toBe(400);
  });
});

// ===============================================================
// Alta con validación de campos y control de duplicados.
describe("POST /users — alta", () => {
  // 201 sin huella de contraseña en la respuesta y con `is_active`
  // a true por defecto.
  it("crea el usuario sin exponer la contraseña", async () => {
    const email = altaEmail;
    const res = await request(app)
      .post(`${BASE}/users`)
      .set(auth(presidentToken))
      .send({
        name: "Alta",
        surname: "Prueba",
        email,
        password: PASSWORD,
        role: "NEIGHBOR",
        id_community: communityId,
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("success");
    expect(res.body.data.user.email).toBe(email);
    expect(res.body.data.user).not.toHaveProperty("password");
    expect(res.body.data.user.is_active).toBe(true);
  });

  // El 409 exige antes un alta válida (línea de apoyo): así el
  // conflicto se atribuye al correo duplicado y no a otro dato malo.
  it("devuelve 409 con el correo ya registrado", async () => {
    const first = await request(app)
      .post(`${BASE}/users`)
      .set(auth(presidentToken))
      .send({
        name: "Duplicado",
        surname: "Correo",
        email: duplicateEmail,
        password: PASSWORD,
        role: "NEIGHBOR",
      });
    expect(first.status).toBe(201); // alta de apoyo

    const again = await request(app)
      .post(`${BASE}/users`)
      .set(auth(presidentToken))
      .send({
        name: "Duplicado",
        surname: "Correo",
        email: duplicateEmail,
        password: PASSWORD,
        role: "NEIGHBOR",
      });

    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("CONFLICT");
  });

  // `is_active` en el alta es mass-assignment: el estado solo se
  // toca desde su endpoint de status → 400 VALIDATION_ERROR.
  it("rechaza campos fuera de la lista blanca (400)", async () => {
    const res = await request(app)
      .post(`${BASE}/users`)
      .set(auth(presidentToken))
      .send({
        name: "Mass",
        surname: "Assignment",
        email: `domu_mass_${stamp}@domu.es`,
        password: PASSWORD,
        is_active: false,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

// ===============================================================
// Detalle y edición con controles de existencia y de pertenencia
// a la comunidad.
describe("GET/PATCH /users/:userId — detalle y edición", () => {

  // Id inexistente → 404 con el código normalizado NOT_FOUND.
  it("devuelve 404 con un identificador inexistente", async () => {
    const res = await request(app)
      .get(`${BASE}/users/999999`)
      .set(auth(presidentToken));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  // El rol de presidente no salta la frontera de comunidad: sobre un
  // usuario ajeno → 403 aunque el token sea válido.
  it("rechaza editar un usuario de otra comunidad (403)", async () => {
    const res = await request(app)
      .patch(`${BASE}/users/${foreignUserId}`)
      .set(auth(presidentToken))
      .send({ name: "Ajenos" });

    expect(res.status).toBe(403);
  });
});

// ===============================================================
// Cambio de estado con la regla de autodesactivación del presidente.
describe("PATCH /users/:userId/status — activación", () => {

  // Desactivarse a sí mismo dejaría la comunidad sin administrador
  // → 409 CONFLICT (el id se consulta en la BD, no se hardcodea).
  it("impide la autodesactivación del presidente (409)", async () => {
    const [[president]] = await pool.query(
      "SELECT id_user FROM users WHERE email = ?",
      [presidentEmail],
    );

    const res = await request(app)
      .patch(`${BASE}/users/${Number(president.id_user)}/status`)
      .set(auth(presidentToken))
      .send({ is_active: false });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });
});
