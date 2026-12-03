// =============================================================
// Tests de seguridad: IDOR, escalada de rol y SQL inyectado.
// =============================================================
//
// Nivel: integración — Vitest + Supertest + MySQL `domu_test`,
// contra la pila real: `authenticateToken`, `authorizeRoles`,
// servicios con comprobación de pertenencia y SQL parametrizado.
//
// Suite mínima (10 casos) con lo esencial de `B3.6e`:
//   · IDOR: nadie lee recursos de otra comunidad ni de otro
//     usuario; el 403 no revela el recurso.
//   · Pertenencia: el presidente de OTRA comunidad no administra
//     la nuestra (la barrera es la membresía, no el rol).
//   · Escalada de rol: el vecino no alcanza rutas `PRESIDENT`;
//     el registro no admite autoasignarse `role`.
//   · SQLi: inyectado en correo, ordenación y búsqueda; la BD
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

// Imports dinámicos DESPUÉS de fijar `domu_test`: la app y el
// pool nacen ya apuntando a la BD de pruebas.
const { default: app } = await import("../src/app.js");
const { pool, closePool } = await import("../src/config/database.js");
const { hashPassword } = await import("../src/security/encryption.js");
const { loginRateLimit } = await import("../src/middlewares/rateLimit.js");

// ---------------------------------------------------------------
// Datos de prueba: 2 comunidades + 4 usuarios + 3 recursos
// ---------------------------------------------------------------
const BASE = "/api/v1";
const PASSWORD = "Vecino1234!";
// Sello de tiempo: hace únicos los códigos de invitación y los
// correos creados dentro de los tests, para no colisionar con
// datos previos que otras suites dejen en `domu_test`.
const stamp = Date.now();

// Cuatro actores en dos comunidades: cruzarlos es lo que
// permite detectar fugas entre comunidades (IDOR).
const presidentEmail = `domu_seg_presidente@domu.es`;
const neighborEmail = `domu_seg_vecino@domu.es`;
const foreignPresidentEmail = `domu_seg_ajeno_presidente@domu.es`;
const foreignNeighborEmail = `domu_seg_ajeno_vecino@domu.es`;

// Claves candidatas del rate limit: supertest entra por
// 127.0.0.1, pero se limpian también las formas IPv4-mapped e
// IPv6 por si el middleware las normaliza distinto.
const LOCAL_IPS = ["127.0.0.1", "::ffff:127.0.0.1", "::1"];
const LOGIN_EMAILS = [
  presidentEmail,
  neighborEmail,
  foreignPresidentEmail,
  foreignNeighborEmail,
];

// Ids rellenos en `beforeAll`: los usan los tests de IDOR como
// identificadores de recursos ajenos.
let communityId; // Nuestra comunidad.
let foreignCommunityId; // Comunidad ajena.
let neighborId; // Vecino de nuestra comunidad (actor y objetivo).

let foreignIssueId; // Incidencia de la comunidad ajena.
let bookingOwnedByPresident; // Reserva de otra persona en nuestra comunidad.
let foreignBookingId; // Reserva de la comunidad ajena.

let neighborToken;
let foreignPresidentToken;

// Cabecera Bearer estándar para las peticiones autenticadas.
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

// Crea los datos propios de la suite: 2 comunidades, 4 usuarios
// (uno por rol/comunidad) y 3 recursos como cebo de IDOR. El
// hash es real (bcrypt) porque el login tiene que funcionar.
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

  // Inserta a los 4 usuarios con el MISMO hash: el login solo
  // necesita la contraseña de la constante `PASSWORD`.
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

  // La crea NUESTRO vecino pero en la comunidad AJENA: el 403
  // debe venir de la pertenencia, no de «no soy el autor».
  // Incidencia en la comunidad ajena (objetivo de IDOR).
  const [foreignIssue] = await pool.query(
    `INSERT INTO issues (id_community, id_user, title, description, category, priority, status)
     VALUES (?, ?, ?, ?, 'OTHER', 'MEDIUM', 'PENDING')`,
    [foreignCommunityId, neighborId, `Incidencia ajena ${stamp}`, "No debería verse"],
  );
  foreignIssueId = foreignIssue.insertId;

  // Reserva en NUESTRA comunidad pero de OTRO usuario: aquí la
  // barrera es la propiedad, no la membresía ni el rol.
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

// Sin este reset, el 429 de un test agotaría el presupuesto
// compartido y haría fallar a los siguientes.
// Límites de login en memoria: se limpian sus claves antes de cada caso.
beforeEach(() => {
  for (const ip of LOCAL_IPS) {
    for (const email of LOGIN_EMAILS) {
      loginRateLimit.resetKey(`${ipKeyGenerator(ip)}|${email}`);
    }
  }
});

// Cierra el pool para que Vitest pueda terminar el proceso.
afterAll(async () => {
  await closePool();
});

// ===============================================================
// Demuestra que la autorización se fija en la pertenencia al
// recurso, no solo en el rol de quien llama.
describe("IDOR — recursos de otra comunidad o de otro usuario", () => {
  // GET y PATCH sobre el mismo recurso ajeno: ambos 403 y con
  // código FORBIDDEN, no 404 ni error interno.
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

  // Dos dimensiones del cebo: reserva de otra comunidad y
  // reserva de otro usuario dentro de la propia.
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

  // El detalle de la comunidad contiene el `invite_code` (llave
  // para unirse): un 403 que lo filtrara anularía la barrera.
  it("la comunidad ajena no se lee: 403 sin filtrar el invite_code", async () => {
    const res = await request(app)
      .get(`${BASE}/communities/${foreignCommunityId}`)
      .set(auth(neighborToken));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    // Ningún campo del cuerpo de la respuesta puede contener la
    // llave de invitación.
    expect(JSON.stringify(res.body)).not.toContain("invite_code");
  });
});

// ===============================================================
// Demuestra que la barrera es la membresía, no el rol: un
// presidente NO es administrador universal.
describe("Pertenencia — el presidente de otra comunidad no administra la nuestra", () => {
  // No basta con el 403: además se vuelve a leer la fila para
  // probar que la BD no cambió.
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
    // MySQL devuelve los booleanos como 0/1: por eso se convierte
    // antes de comparar.
    expect(Number(row.is_active)).toBe(1);
    expect(row.name).toBe("Comunidad Seguridad");
  });

  // El intruso intenta además CREAR un usuario en nuestra
  // comunidad: si el 403 fallara, nacería una cuenta en
  // territorio ajeno.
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

    // Trampa final: se comprueba la BD, no solo la respuesta HTTP.
    // Ni el usuario cambia de nombre ni nace el nuevo.
    const [[usuario]] = await pool.query("SELECT name FROM users WHERE id_user = ?", [neighborId]);
    expect(usuario.name).toBe("Seguridad");
    const [[nuevos]] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE email = ?", [
      `domu_seg_intruso_${stamp}@domu.es`,
    ]);
    expect(Number(nuevos.total)).toBe(0);
  });
});

// ===============================================================
// Demuestra que `authorizeRoles` corta cada dominio ANTES de
// tocar la BD.
describe("Escalada de rol — el vecino no alcanza rutas de presidente", () => {
  // Rutas representativas de cada dominio (una petición por dominio):
  // el 403 lo devuelve `authorizeRoles` antes de tocar la BD.
  const rutas = [
    ["get", "/users"],
    ["post", "/users", { name: "A", surname: "B", email: "a@b.es", password: PASSWORD }],
    ["post", "/communities", { name: "N", address: "C", city: "M", postal_code: "28001" }],
    ["patch", "/communities/1/status", { is_active: false }],
    ["post", "/communities/1/members", { id_user: 2 }],
    ["post", "/meetings/communities/1", { date: "2027-01-10", start_time: "10:00:00", end_time: "11:00:00", title: "J" }],
    ["patch", "/meetings/1/status", { state: "CANCELLED" }],
    ["patch", "/votes/1/status", { status: "CLOSED" }],
    ["patch", "/issues/1/status", { status: "IN_PROGRESS" }],
    ["delete", "/issues/1"],
    ["patch", "/bookings/1/status", { status: "REJECTED" }],
  ];

  // En vez de un assert por ruta, se acumulan los fallos: si
  // alguna se colara, el propio error dirá cuál.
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

    // Lista vacía = las 11 rutas respondieron 403 FORBIDDEN.
    expect(fallidos).toEqual([]);
  });

  // El registro público ignora campos de servidor (`role`,
  // `id_community`, `is_active`): si se aceptaran, cualquiera se
  // haría presidente.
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
    // El mensaje confirma que el rechazo es por campo desconocido
    // (lista blanca del modelo), no por otra validación colateral.
    expect(JSON.stringify(res.body)).toContain("no está permitido");
  });
});

// ===============================================================
// Demuestra que la entrada hostil o se rechaza en validación o
// se trata como texto: nunca llega a la consulta.
describe("Inyección SQL (SQLi)", () => {
  // El correo inyectado no llega a la BD: la validación de
  // formato lo corta. Si llegara a autenticar, habría bypass.
  it("rechaza un correo con SQL en el login (400, sin token)", async () => {
    const res = await request(app).post(`${BASE}/auth/login`).send({
      email: "admin@domu.es' OR '1'='1' --",
      password: PASSWORD,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    // Ni siquiera en el error se emite token alguno.
    expect(res.body.data?.token).toBeUndefined();
  });

  // `sort`/`order` son lista blanca de campos: cualquier valor
  // fuera se rechaza antes de montar la consulta.
  it("rechaza SQL en los parámetros de ordenación (400, lista blanca)", async () => {
    const sort = await request(app)
      .get(`${BASE}/issues/communities/${communityId}`)
      .query({ sort: "id_issue;DROP TABLE issues" })
      .set(auth(neighborToken));
    const order = await request(app)
      .get(`${BASE}/issues/communities/${communityId}`)
      .query({ order: "asc;DELETE FROM issues" })
      .set(auth(neighborToken));

    expect(sort.status).toBe(400);
    expect(sort.body.error.code).toBe("VALIDATION_ERROR");
    expect(order.status).toBe(400);
    expect(order.body.error.code).toBe("VALIDATION_ERROR");
  });

  // El `search` inyectado viaja como parámetro: la petición
  // responde 200 con lista, y la comprobación de conteos prueba
  // que no se ejecutó ningún DROP.
  it("trata el SQL de la búsqueda como texto y la BD queda intacta", async () => {
    const res = await request(app)
      .get(`${BASE}/issues/communities/${communityId}`)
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
    // Si un DROP se hubiera ejecutado, estas tablas estarían
    // vacías o ni siquiera existirían.
    expect(rows[0].communities).toBeGreaterThan(0);
    expect(rows[0].users).toBeGreaterThan(0);
    expect(rows[0].issues).toBeGreaterThan(0);
    expect(rows[0].bookings).toBeGreaterThan(0);
  });
});
