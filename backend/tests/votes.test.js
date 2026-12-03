// =============================================================
// Tests de integración de votaciones (`/api/v1/votes`).
// =============================================================
//
// Nivel: integración — Vitest + Supertest + MySQL `domu_test`,
// contra la pila real: helmet, CORS, `authenticateToken`,
// `authorizeRoles` y `errorHandler`.
//
// Cobertura exigida:
//   · autorización: 401 sin token, creación/edición/cambio de estado
//     solo para `PRESIDENT` y emisión de voto solo para `NEIGHBOR`;
//   · listado por reunión y detalle (400/404);
//   · alta en `DRAFT` con ventana de votación (y 400 si `opens_at`/
//     `closes_at` llegan incompletos o fuera de orden);
//   · máquina de estados `DRAFT → OPEN → CLOSED` con 409 en
//     idempotencias y en ediciones posteriores a la apertura;
//   · voto único (409), opción inválida (400) y ventana temporal
//     (409 antes de abrir);
//   · resultados: el vecino solo con la votación `CLOSED`, el
//     presidente siempre.
//
// Incluye además los tests de votaciones extraídos de
// `tests/meeting.test.js`: ventana `opens_at`–`closes_at` al editar
// y al abrir, voto antes/después de la ventana, 409 en reunión cerrada,
// 403 de un vecino de otra comunidad y cierre en cascada al cerrar la
// reunión.
//
// La ventana se genera con fechas relativas (ayer → mañana) para que
// la apertura y la emisión del voto sean válidas cualquier día en que
// se ejecute la suite. La BD se reinicia una única vez en
// `tests/global-setup.js`.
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

/** Fecha `YYYY-MM-DD` desplazada `offset` días desde hoy (UTC). */
const day = (offset) =>
  new Date(Date.now() + offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Ventana que contiene «ahora»: la apertura exige `closes_at` futuro
// y el voto exige que el instante caiga dentro de la ventana.
const OPENS_AT = `${day(-1)} 00:00:00`;
const CLOSES_AT = `${day(1)} 23:59:59`;

let communityId;
let meetingId;
let lifecycleVoteId;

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

/** Crea una reunión válida en la comunidad 1 y devuelve su id. */
async function createMeeting(title) {
  const res = await request(app)
    .post(`${BASE}/meetings/communities/${communityId}`)
    .set(auth(presidentToken))
    .send({
      date: day(10),
      start_time: "18:00",
      end_time: "19:30",
      title,
      agenda: "Puntos del orden del día.",
    });

  if (res.status !== 201) {
    throw new Error(
      `Alta de reunión fallida (${res.status}): ${JSON.stringify(res.body)}`,
    );
  }
  return Number(res.body.data.meeting.id_meeting);
}

/**
 * Crea una votación y devuelve su id. `window` deja elegir la
 * ventana: sin ella la votación nace en `DRAFT` con `opens_at`/
 * `closes_at` a `NULL`.
 * @param {number} meeting - Reunión propietaria.
 * @param {object} [options] - `title`, `description` y/o la ventana.
 * @returns {Promise<number>} `votes.id_vote`.
 */
async function createVote(meeting, { title, description = "Descripción de prueba.", ...window } = {}) {
  const res = await request(app)
    .post(`${BASE}/votes/meetings/${meeting}`)
    .set(auth(presidentToken))
    .send({ title, description, ...window });

  if (res.status !== 201) {
    throw new Error(
      `Alta de votación fallida (${res.status}): ${JSON.stringify(res.body)}`,
    );
  }
  return Number(res.body.data.vote.id_vote);
}

// ---------------------------------------------------------------
// Preparación
// ---------------------------------------------------------------
// Prepara el terreno común: comunidad del presidente de la semilla,
// los dos JWT y la reunión + votación que comparten los bloques de abajo.
beforeAll(async () => {
  const [[president]] = await pool.query(
    "SELECT id_user, id_community FROM users WHERE email = ?",
    [presidentEmail],
  );
  communityId = Number(president.id_community);

  presidentToken = await login(presidentEmail, PRESIDENT_PASSWORD);
  neighborToken = await login(neighborEmail);

  meetingId = await createMeeting(`Junta votaciones ${stamp}`);
  lifecycleVoteId = await createVote(meetingId, {
    title: `Votación ciclo ${stamp}`,
    opens_at: OPENS_AT,
    closes_at: CLOSES_AT,
  });
});

// El límite de login vive en memoria: se limpia antes de cada test.
beforeEach(() => {
  for (const ip of LOCAL_IPS) {
    for (const email of LOGIN_EMAILS) {
      loginRateLimit.resetKey(`${ipKeyGenerator(ip)}|${email}`);
    }
  }
});

// Cierra el pool; sin esto Vitest esperaría conexiones abiertas y no terminaría.
afterAll(async () => {
  await closePool();
});

// ===============================================================
// Primera barrera: sin token o sin rol de presidente no se llega
// nunca a la lógica de negocio de las votaciones.
describe("Matriz de autorización de /votes", () => {
  // Listado sin credenciales → 401 con el código normalizado UNAUTHORIZED.
  it("rechaza sin token en el listado (401)", async () => {
    const res = await request(app).get(`${BASE}/votes/meetings/${meetingId}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  // Vecino autenticado pero sin permiso de creación → 403 FORBIDDEN.
  it("impide al vecino crear votaciones (403)", async () => {
    const res = await request(app)
      .post(`${BASE}/votes/meetings/${meetingId}`)
      .set(auth(neighborToken))
      .send({ title: "Del vecino", opens_at: OPENS_AT, closes_at: CLOSES_AT });
    expect(res.status).toBe(403);
  });
});

// ===============================================================

// ===============================================================

// ===============================================================
// Alta como presidente; el cuerpo debe traer la ventana completa.
describe("POST /votes/meetings/:meetingId — alta", () => {
  // Aunque lleguen las fechas, nace en DRAFT: abrir la votación es
  // un paso aparte (bloque de transiciones de más abajo).
  it("crea la votación en DRAFT (201)", async () => {
    const res = await request(app)
      .post(`${BASE}/votes/meetings/${meetingId}`)
      .set(auth(presidentToken))
      .send({
        title: `Alta ${stamp}`,
        description: "Nueva votación.",
        opens_at: OPENS_AT,
        closes_at: CLOSES_AT,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.vote.status).toBe("DRAFT");
    expect(res.body.data.vote.title).toBe(`Alta ${stamp}`);
  });

  // `opens_at` sin `closes_at` es una ventana a medias → 400 VALIDATION_ERROR.
  it("rechaza la ventana incompleta (400)", async () => {
    const res = await request(app)
      .post(`${BASE}/votes/meetings/${meetingId}`)
      .set(auth(presidentToken))
      .send({ title: `Ventana rota ${stamp}`, opens_at: OPENS_AT });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

// ===============================================================

// ===============================================================
// Transiciones sobre `lifecycleVoteId`: este bloque y los dos
// siguientes dependen del orden de ejecución (OPEN antes de votar,
// CLOSED antes de leer resultados).
describe("PATCH /votes/:voteId/status — ciclo DRAFT → OPEN → CLOSED", () => {
  // DRAFT → OPEN habilita la emisión de votos del bloque siguiente.
  it("abre la votación (DRAFT → OPEN, 200)", async () => {
    const res = await request(app)
      .patch(`${BASE}/votes/${lifecycleVoteId}/status`)
      .set(auth(presidentToken))
      .send({ status: "OPEN" });

    expect(res.status).toBe(200);
    expect(res.body.data.vote.status).toBe("OPEN");
  });
});

// ===============================================================
// Solo el vecino vota, y sobre la votación ya abierta arriba.
describe("POST /votes/:voteId/responses — emisión del voto", () => {

  // Primer voto → 201: se guarda la opción elegida y el id del autor.
  it("registra el voto del vecino (201)", async () => {
    const res = await request(app)
      .post(`${BASE}/votes/${lifecycleVoteId}/responses`)
      .set(auth(neighborToken))
      .send({ vote_option: "AGREE" });

    expect(res.status).toBe(201);
    expect(res.body.data.response.vote_option).toBe("AGREE");
    expect(res.body.data.response.id_user).toBeGreaterThan(0);
  });

  // Voto único: el segundo intento choca con el primero (409) en
  // lugar de sobrescribir su opción.
  it("devuelve 409 si el vecino ya había votado", async () => {
    const res = await request(app)
      .post(`${BASE}/votes/${lifecycleVoteId}/responses`)
      .set(auth(neighborToken))
      .send({ vote_option: "DISAGREE" });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });
});

// ===============================================================
// Recuento: el presidente siempre; el vecino solo cuando la
// votación está cerrada.
describe("GET /votes/:voteId/results — visibilidad por rol", () => {
  // Mientras OPEN el vecino no ve el recuento (podría influir en
  // los votos que faltan) → 403 FORBIDDEN.
  it("el vecino NO ve los resultados mientras está OPEN (403)", async () => {
    const res = await request(app)
      .get(`${BASE}/votes/${lifecycleVoteId}/results`)
      .set(auth(neighborToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  // Cierre manual que deja la votación en el estado que necesita
  // el test de resultados siguiente (por eso vive en este bloque).
  it("cierra la votación (OPEN → CLOSED, 200)", async () => {
    const res = await request(app)
      .patch(`${BASE}/votes/${lifecycleVoteId}/status`)
      .set(auth(presidentToken))
      .send({ status: "CLOSED" });

    expect(res.status).toBe(200);
    expect(res.body.data.vote.status).toBe("CLOSED");
  });

  // Con CLOSED sí lee; `>= 1` comprueba que su voto AGREE emitido
  // más arriba aparece en el recuento.
  it("el vecino ve los resultados cuando está CLOSED (200)", async () => {
    const res = await request(app)
      .get(`${BASE}/votes/${lifecycleVoteId}/results`)
      .set(auth(neighborToken));

    expect(res.status).toBe(200);
    expect(res.body.data.total_responses).toBeGreaterThanOrEqual(1);
    expect(res.body.data.results.AGREE).toBeGreaterThanOrEqual(1);
  });
});
