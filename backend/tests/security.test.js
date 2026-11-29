// =============================================================
// Tests de seguridad: IDOR, escalada de rol y SQL inyectado.
// =============================================================
//
// Nivel: integración — Vitest + Supertest + MySQL `domu_test`,
// contra la pila real: `authenticateToken`, `authorizeRoles`,
// servicios con comprobación de pertenencia y SQL parametrizado.
//
// Suite mínima (10 casos) con lo esencial de `B3.6e`:
//   · **IDOR**: nadie lee recursos de otra comunidad ni de otro
//     usuario; el 403 no revela el recurso.
//   · **Pertenencia**: el presidente de OTRA comunidad no administra
//     la nuestra (la barrera es la membresía, no el rol).
//   · **Escalada de rol**: el vecino no alcanza rutas `PRESIDENT`;
//     el registro no admite autoasignarse `role`.
//   · **SQLi**: inyectado en correo, ordenación y búsqueda; la BD
//     queda intacta.
//
// La BD se reinicia una única vez en `tests/global-setup.js`; este
// fichero inserta sus propios datos con sello autogenerado.
// =============================================================

import { ipKeyGenerator } from "express-rate-limit";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// ---------------------------------------------------------------
// 1. Entorno: apuntar a `domu_test` ANTES de cargar la aplicación.
// ---------------------------------------------------------------
process.env.NODE_ENV = "test";
process.env.DB_NAME = "domu_test";

const { default: app } = await import("../src/app.js");
const { pool, closePool } = await import("../src/config/database.js");
const { hashPassword } = await import("../src/security/encryption.js");
const { loginRateLimit } = await import("../src/middlewares/rateLimit.js");

// ---------------------------------------------------------------
// Datos de prueba: 2 comunidades + 4 usuarios + 3 recursos
// ---------------------------------------------------------------
const BASE = "/api/v1";
const PASSWORD = "Vecino1234!";
const stamp = Date.now();

const presidentEmail = `domu_seg_presidente@domu.es`;
const neighborEmail = `domu_seg_vecino@domu.es`;
const foreignPresidentEmail = `domu_seg_ajeno_presidente@domu.es`;
const foreignNeighborEmail = `domu_seg_ajeno_vecino@domu.es`;

const LOCAL_IPS = ["127.0.0.1", "::ffff:127.0.0.1", "::1"];
const LOGIN_EMAILS = [
  presidentEmail,
  neighborEmail,
  foreignPresidentEmail,
  foreignNeighborEmail,
];

let communityId; // Nuestra comunidad.
let foreignCommunityId; // Comunidad ajena.
let neighborId; // Vecino de nuestra comunidad (actor y objetivo).

let foreignIssueId; // Incidencia de la comunidad ajena.
let bookingOwnedByPresident; // Reserva de otra persona en nuestra comunidad.
let foreignBookingId; // Reserva de la comunidad ajena.

let neighborToken;
let foreignPresidentToken;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** Fecha futura en `YYYY-MM-DD` (la validación prohíbe el pasado). */
function futureDate(daysAhead) {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
}

/** Login directo para obtener el JWT de un usuario de prueba. */
async function login(email) {
  const res = await request(app)
    .post(`${BASE}/auth/login`)
    .send({ email, password: PASSWORD });

  if (res.status !== 200) {
    throw new Error(`Login fallido (${res.status}): ${JSON.stringify(res.body)}`);
  }
  return res.body.data.token;
}

beforeAll(async () => {
  const hash = await hashPassword(PASSWORD);

  const [community] = await pool.query(
    `INSERT INTO communities (name, address, city, postal_code, invite_code, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    ["Comunidad Seguridad", "Calle Seguridad 1", "Madrid", "28011", `SEGU${stamp % 10000000}`],
  );
  communityId = community.insertId;

  const [foreign] = await pool.query(
    `INSERT INTO communities (name, address, city, postal_code, invite_code, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    ["Comunidad Ajena", "Calle Ajena 2", "Madrid", "28012", `AJEN${stamp % 10000000}`],
  );
  foreignCommunityId = foreign.insertId;

  const insertUser = async (name, surname, email, role, idCommunity) => {
    const [result] = await pool.query(
      `INSERT INTO users (name, surname, email, password, role, id_community, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [name, surname, email, hash, role, idCommunity],
    );
    return result.insertId;
  };

  const presidentId = await insertUser("Seguridad", "Presidente", presidentEmail, "PRESIDENT", communityId);
  neighborId = await insertUser("Seguridad", "Vecino", neighborEmail, "NEIGHBOR", communityId);
  await insertUser("Ajeno", "Presidente", foreignPresidentEmail, "PRESIDENT", foreignCommunityId);
  await insertUser("Ajena", "Vecina", foreignNeighborEmail, "NEIGHBOR", foreignCommunityId);

  // Incidencia en la comunidad ajena (objetivo de IDOR).
  const [foreignIssue] = await pool.query(
    `INSERT INTO issues (id_community, id_user, title, description, category, priority, status)
     VALUES (?, ?, ?, ?, 'OTHER', 'MEDIUM', 'PENDING')`,
    [foreignCommunityId, neighborId, `Incidencia ajena ${stamp}`, "No debería verse"],
  );
  foreignIssueId = foreignIssue.insertId;

  // Reserva propia de OTRO usuario (IDOR dentro de la comunidad).
  const [bookingPresident] = await pool.query(
    `INSERT INTO bookings (id_community, id_user, space_name, booking_date, start_time, end_time, status)
     VALUES (?, ?, 'Salon', ?, '10:00:00', '11:30:00', 'CONFIRMED')`,
    [communityId, presidentId, futureDate(12)],
  );
  bookingOwnedByPresident = bookingPresident.insertId;

  // Reserva de la comunidad ajena.
  const [foreignBooking] = await pool.query(
    `INSERT INTO bookings (id_community, id_user, space_name, booking_date, start_time, end_time, status)
     VALUES (?, ?, 'Pista', ?, '09:00:00', '10:00:00', 'CONFIRMED')`,
    [foreignCommunityId, neighborId, futureDate(14)],
  );
  foreignBookingId = foreignBooking.insertId;

  neighborToken = await login(neighborEmail);
  foreignPresidentToken = await login(foreignPresidentEmail);
});

// Límites de login en memoria: se limpian sus claves antes de cada caso.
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
describe("IDOR — recursos de otra comunidad o de otro usuario", () => {
  it("un vecino no lee ni edita una incidencia ajena (403)", async () => {
    const lectura = await request(app)
      .get(`${BASE}/issues/${foreignIssueId}`)
      .set(auth(neighborToken));
    const edicion = await request(app)
      .patch(`${BASE}/issues/${foreignIssueId}`)
      .set(auth(neighborToken))
      .send({ title: "Intento de edición ajena" });

    expect(lectura.status).toBe(403);
    expect(lectura.body.error.code).toBe("FORBIDDEN");
    expect(edicion.status).toBe(403);
  });

  it("un vecino no lee una reserva ajena ni la de otro usuario de su comunidad (403)", async () => {
    const ajena = await request(app)
      .get(`${BASE}/bookings/${foreignBookingId}`)
      .set(auth(neighborToken));
    const deOtro = await request(app)
      .get(`${BASE}/bookings/${bookingOwnedByPresident}`)
      .set(auth(neighborToken));

    expect(ajena.status).toBe(403);
    expect(deOtro.status).toBe(403);
    expect(deOtro.body.error.code).toBe("FORBIDDEN");
  });

  it("la comunidad ajena no se lee: 403 sin filtrar el invite_code", async () => {
    const res = await request(app)
      .get(`${BASE}/communities/${foreignCommunityId}`)
      .set(auth(neighborToken));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect(JSON.stringify(res.body)).not.toContain("invite_code");
  });
});

// ===============================================================
describe("Pertenencia — el presidente de otra comunidad no administra la nuestra", () => {
  it("no archiva ni edita nuestra comunidad (403) y ésta queda intacta", async () => {
    const archivar = await request(app)
      .patch(`${BASE}/communities/${communityId}/status`)
      .set(auth(foreignPresidentToken))
      .send({ is_active: false });
    const editar = await request(app)
      .patch(`${BASE}/communities/${communityId}`)
      .set(auth(foreignPresidentToken))
      .send({ name: "Comunidad hackeada" });

    expect(archivar.status).toBe(403);
    expect(editar.status).toBe(403);

    const [[row]] = await pool.query(
      "SELECT name, is_active FROM communities WHERE id_community = ?",
      [communityId],
    );
    expect(Number(row.is_active)).toBe(1);
    expect(row.name).toBe("Comunidad Seguridad");
  });

  it("no lee, edita ni da de alta usuarios en nuestra comunidad (403)", async () => {
    const lectura = await request(app)
      .get(`${BASE}/users/${neighborId}`)
      .set(auth(foreignPresidentToken));
    const edicion = await request(app)
      .patch(`${BASE}/users/${neighborId}`)
      .set(auth(foreignPresidentToken))
      .send({ name: "Nombre cambiado" });
    const alta = await request(app)
      .post(`${BASE}/users`)
      .set(auth(foreignPresidentToken))
      .send({
        name: "Intruso",
        surname: "Comunidad",
        email: `domu_seg_intruso_${stamp}@domu.es`,
        password: PASSWORD,
        id_community: communityId,
      });

    expect(lectura.status).toBe(403);
    expect(edicion.status).toBe(403);
    expect(alta.status).toBe(403);

    // Ni el usuario cambia de nombre ni nace el nuevo.
    const [[usuario]] = await pool.query("SELECT name FROM users WHERE id_user = ?", [neighborId]);
    expect(usuario.name).toBe("Seguridad");
    const [[nuevos]] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE email = ?", [
      `domu_seg_intruso_${stamp}@domu.es`,
    ]);
    expect(Number(nuevos.total)).toBe(0);
  });

  it("su listado de usuarios no contiene los de nuestra comunidad (200)", async () => {
    const res = await request(app)
      .get(`${BASE}/users`)
      .set(auth(foreignPresidentToken));

    expect(res.status).toBe(200);
    const ids = res.body.data.users.map((user) => Number(user.id_user));
    expect(ids).not.toContain(neighborId);
  });
});

// ===============================================================
describe("Escalada de rol — el vecino no alcanza rutas de presidente", () => {
  // Rutas representativas de cada dominio (una petición por dominio):
  // el 403 lo devuelve `authorizeRoles` antes de tocar la BD.
  const rutas = [
    ["get", "/users"],
    ["post", "/users", { name: "A", surname: "B", email: "a@b.es", password: PASSWORD }],
    ["post", "/communities", { name: "N", address: "C", city: "M", postal_code: "28001" }],
    ["patch", "/communities/1/status", { is_active: false }],
    ["post", "/communities/1/members", { id_user: 2 }],
    ["post", "/communities/1/meetings", { date: "2027-01-10", start_time: "10:00:00", end_time: "11:00:00", title: "J" }],
    ["patch", "/meetings/1/status", { state: "CANCELLED" }],
    ["patch", "/votes/1/status", { status: "CLOSED" }],
    ["patch", "/issues/1/status", { status: "IN_PROGRESS" }],
    ["delete", "/issues/1"],
    ["patch", "/bookings/1/status", { status: "REJECTED" }],
  ];

  it("todas las rutas de presidente responden 403 FORBIDDEN al vecino", async () => {
    const fallidos = [];

    for (const [method, path, body] of rutas) {
      let petition = request(app)[method](`${BASE}${path}`).set(auth(neighborToken));
      if (body) petition = petition.send(body);
      const res = await petition;

      if (res.status !== 403 || res.body?.error?.code !== "FORBIDDEN") {
        fallidos.push(`${method.toUpperCase()} ${path} → ${res.status}`);
      }
    }

    expect(fallidos).toEqual([]);
  });

  it("el registro no admite autoasignarse rol ni comunidad (400)", async () => {
    const res = await request(app).post(`${BASE}/auth/register`).send({
      name: "Impostor",
      surname: "Escalada",
      email: `domu_seg_impostor_${stamp}@domu.es`,
      password: PASSWORD,
      role: "PRESIDENT",
      id_community: communityId,
      is_active: true,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(JSON.stringify(res.body)).toContain("no está permitido");
  });
});

// ===============================================================
describe("Inyección SQL (SQLi)", () => {
  it("rechaza un correo con SQL en el login (400, sin token)", async () => {
    const res = await request(app).post(`${BASE}/auth/login`).send({
      email: "admin@domu.es' OR '1'='1' --",
      password: PASSWORD,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.data?.token).toBeUndefined();
  });

  it("rechaza SQL en los parámetros de ordenación (400, lista blanca)", async () => {
    const sort = await request(app)
      .get(`${BASE}/communities/${communityId}/issues`)
      .query({ sort: "id_issue;DROP TABLE issues" })
      .set(auth(neighborToken));
    const order = await request(app)
      .get(`${BASE}/communities/${communityId}/issues`)
      .query({ order: "asc;DELETE FROM issues" })
      .set(auth(neighborToken));

    expect(sort.status).toBe(400);
    expect(sort.body.error.code).toBe("VALIDATION_ERROR");
    expect(order.status).toBe(400);
    expect(order.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("trata el SQL de la búsqueda como texto y la BD queda intacta", async () => {
    const res = await request(app)
      .get(`${BASE}/communities/${communityId}/issues`)
      .query({ search: "'; DROP TABLE users; --" })
      .set(auth(neighborToken));

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.issues)).toBe(true);

    const [rows] = await pool.query(
      `SELECT
        (SELECT COUNT(*) FROM communities) AS communities,
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM issues) AS issues,
        (SELECT COUNT(*) FROM bookings) AS bookings`,
    );
    expect(rows[0].communities).toBeGreaterThan(0);
    expect(rows[0].users).toBeGreaterThan(0);
    expect(rows[0].issues).toBeGreaterThan(0);
    expect(rows[0].bookings).toBeGreaterThan(0);
  });
});
