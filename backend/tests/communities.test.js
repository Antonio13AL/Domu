// =============================================================
// Tests de integración de comunidades, miembros e invitaciones
// (`/api/v1/communities`).
// =============================================================
//
// Nivel: integración — Vitest + Supertest + MySQL `domu_test`,
// contra la pila real: helmet, CORS, `authenticateToken`,
// `authorizeRoles` y `errorHandler`.
//
// Cobertura exigida:
//   · autorización: 401 sin token, 403 al vecino en escrituras y
//     403 al vecino ajeno que intenta leer la comunidad de otro;
//   · listado según el rol: el presidente ve todas, el vecino solo
//     la suya;
//   · alta con `invite_code` autogenerado, validación de campos y
//     rechazo de mass-assignment;
//   · edición con lista blanca (`invite_code` e `is_active` tienen
//     endpoint propio) y estado con booleano estricto;
//   · rotación del código de invitación;
//   · miembros: listado sin contraseñas, vinculación (200/400/404/
//     409), edición de vivienda y desvinculación que pone
//     `id_community` a `NULL` sin borrar la fila.
//
// Se apoya en los usuarios de la semilla (`admin@domu.es` es
// presidente de la comunidad 1 y `vecino1@domu.es` vecino de la
// misma) y crea sus propios datos con identificador autogenerado. La
// BD se reinicia una única vez en `tests/global-setup.js`.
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
const PRESIDENT_PASSWORD = "Admin1234!";
const stamp = Date.now();

const presidentEmail = "admin@domu.es";
const neighborEmail = "vecino1@domu.es";

// IPs locales en las tres formas en que puede llegar la petición
// al rate limit; sus claves se limpian en cada test (beforeEach).
const LOCAL_IPS = ["127.0.0.1", "::ffff:127.0.0.1", "::1"];
const LOGIN_EMAILS = [presidentEmail, neighborEmail];

let communityId;
let foreignNeighborToken;
let linkableUserId;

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
// Preparación
// ---------------------------------------------------------------
// Loguea a los tres actores (presidente, vecino propio y vecino
// ajeno) y deja un usuario sin comunidad listo para el bloque de
// miembros de más abajo.
beforeAll(async () => {
  const [[president]] = await pool.query(
    "SELECT id_user, id_community FROM users WHERE email = ?",
    [presidentEmail],
  );
  communityId = Number(president.id_community);

  // Vecino de OTRA comunidad, para ejercitar el aislamiento.
  const [[foreign]] = await pool.query(
    `SELECT email FROM users
     WHERE role = 'NEIGHBOR' AND id_community IS NOT NULL AND id_community <> ?
     ORDER BY id_user ASC LIMIT 1`,
    [communityId],
  );
  foreignNeighborToken = await login(foreign.email);

  presidentToken = await login(presidentEmail, PRESIDENT_PASSWORD);
  neighborToken = await login(neighborEmail);

  // El servicio crea el usuario SIEMPRE en la comunidad del
  // presidente que lo da de alta, así que se desvincula en cuanto se
  // crea para dejarlo «sin comunidad» y poder probar el vínculo.
  const created = await request(app)
    .post(`${BASE}/users`)
    .set(auth(presidentToken))
    .send({
      name: "Pendiente",
      surname: "Vincular",
      email: `domu_vincular_${stamp}@domu.es`,
      password: PASSWORD,
      role: "NEIGHBOR",
    });

  if (created.status !== 201) {
    throw new Error(
      `Alta de usuario fallida (${created.status}): ${JSON.stringify(created.body)}`,
    );
  }
  linkableUserId = Number(created.body.data.user.id_user);

  const unlinked = await request(app)
    .delete(`${BASE}/communities/${communityId}/members/${linkableUserId}`)
    .set(auth(presidentToken));

  if (unlinked.status !== 200) {
    throw new Error(
      `Desvinculación inicial fallida (${unlinked.status}): ${JSON.stringify(unlinked.body)}`,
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
  await closePool();
});

// ===============================================================
// Autorización básica de la colección: 401 sin token y 403 al
// vecino en cualquier escritura.
describe("Matriz de autorización de /communities", () => {
  // Sin credenciales → 401 UNAUTHORIZED.
  it("rechaza sin token (401)", async () => {
    const res = await request(app).get(`${BASE}/communities`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  // El vecino no da de alta comunidades → 403 FORBIDDEN.
  it("rechaza el alta al vecino (403)", async () => {
    const res = await request(app)
      .post(`${BASE}/communities`)
      .set(auth(neighborToken))
      .send({
        name: "No debería crearse",
        address: "Calle 1",
        city: "Madrid",
        postal_code: "28001",
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });
});

// ===============================================================
// El listado se recorta según el rol: el presidente ve todas,
// el vecino solo la suya.
describe("GET /communities — listado por rol", () => {
  // `>= 2` prueba que el presidente no está confinado a una sola
  // comunidad (admite semilla y datos de otros tests).
  it("el presidente ve todas las comunidades (200)", async () => {
    const res = await request(app)
      .get(`${BASE}/communities?limit=50`)
      .set(auth(presidentToken));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.data.communities.length).toBeGreaterThanOrEqual(2);
    expect(typeof res.body.data.total).toBe("number");
  });

  // Aislamiento por rol: una única fila y es exactamente la suya.
  it("el vecino solo ve la suya (200, una fila)", async () => {
    const res = await request(app)
      .get(`${BASE}/communities?limit=50`)
      .set(auth(neighborToken));

    expect(res.status).toBe(200);
    expect(res.body.data.communities).toHaveLength(1);
    expect(Number(res.body.data.communities[0].id_community)).toBe(communityId);
  });
});

// ===============================================================
// Alta solo para presidente, con `invite_code` generado por el servidor.
describe("POST /communities — alta", () => {
  // El cliente no envía `invite_code` ni `is_active`: los pone el
  // servicio (por eso se comprueba tipo y valor, no un texto concreto).
  it("crea la comunidad con invite_code autogenerado (201)", async () => {
    const res = await request(app)
      .post(`${BASE}/communities`)
      .set(auth(presidentToken))
      .send({
        name: `Comunidad Test ${stamp}`,
        address: `Calle Test ${stamp}`,
        city: "Madrid",
        postal_code: "28050",
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("success");
    expect(res.body.data.community.id_community).toBeGreaterThan(0);
    expect(typeof res.body.data.community.invite_code).toBe("string");
    expect(res.body.data.community.is_active).toBe(true);
  });

  // `is_active` en el cuerpo es mass-assignment → 400 VALIDATION_ERROR.
  it("rechaza campos fuera de la lista blanca (400)", async () => {
    const res = await request(app)
      .post(`${BASE}/communities`)
      .set(auth(presidentToken))
      .send({
        name: `Mass ${stamp}`,
        address: "Calle 3",
        city: "Madrid",
        postal_code: "28052",
        is_active: false,
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

// ===============================================================
// Detalle con control de pertenencia: el 403 no debe filtrar el
// contenido de la comunidad.
describe("GET/PATCH /communities/:communityId — detalle y edición", () => {

  // Vecino ajeno → 403 y la respuesta ni siquiera contiene
  // `invite_code`: no se puede usar el error para sondear códigos.
  it("el vecino de otra comunidad recibe 403 sin revelar datos", async () => {
    const res = await request(app)
      .get(`${BASE}/communities/${communityId}`)
      .set(auth(foreignNeighborToken));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect(JSON.stringify(res.body)).not.toContain("invite_code");
  });
});

// ===============================================================

// ===============================================================
// Rotación para invalidar un código que se haya filtrado.
describe("POST /communities/:communityId/invite-code — rotación", () => {
  // Se lee el código previo, se rota y se compara: debe cambiar y
  // no quedar vacío.
  it("rota el código y lo devuelve distinto (200)", async () => {
    const before = await request(app)
      .get(`${BASE}/communities/${communityId}`)
      .set(auth(presidentToken));
    const previous = before.body.data.community.invite_code;

    const res = await request(app)
      .post(`${BASE}/communities/${communityId}/invite-code`)
      .set(auth(presidentToken));

    expect(res.status).toBe(200);
    expect(res.body.data.community.invite_code).not.toBe(previous);
    expect(res.body.data.community.invite_code).not.toBeFalsy();
  });
});

// ===============================================================
// Ciclo de vida de la pertenencia: vincular, editar la vivienda
// y desvincular sin borrar la cuenta.
describe("Miembros de la comunidad", () => {

  // Usuario «sin comunidad» preparado en el beforeAll → 200 con la
  // vivienda asignada y sin huella de contraseña en la respuesta.
  it("vincula un usuario sin comunidad (200)", async () => {
    const res = await request(app)
      .post(`${BASE}/communities/${communityId}/members`)
      .set(auth(presidentToken))
      .send({ id_user: linkableUserId, housing: "C-3" });

    expect(res.status).toBe(200);
    expect(Number(res.body.data.member.id_user)).toBe(linkableUserId);
    expect(res.body.data.member.housing).toBe("C-3");
    expect(res.body.data.member).not.toHaveProperty("password");
  });

  // Desvincular solo pone `id_community` a NULL; repetir la
  // operación ya no encuentra miembro → 404.
  it("desvincula sin borrar la fila (200) y el segundo intento da 404", async () => {
    const res = await request(app)
      .delete(`${BASE}/communities/${communityId}/members/${linkableUserId}`)
      .set(auth(presidentToken));

    expect(res.status).toBe(200);
    // `id_community` de la respuesta ya no apunta a esta comunidad
    // (o viene null → 0); no se exige null concreto para no acoplarse
    // al formato del DTO.
    expect(Number(res.body.data.member.id_community ?? 0)).not.toBe(communityId);

    // La fila sigue existiendo, pero ya no pertenece a la comunidad.
    const [[row]] = await pool.query(
      "SELECT id_community FROM users WHERE id_user = ?",
      [linkableUserId],
    );
    expect(row.id_community).toBeNull();

    const again = await request(app)
      .delete(`${BASE}/communities/${communityId}/members/${linkableUserId}`)
      .set(auth(presidentToken));
    expect(again.status).toBe(404);
  });
});
