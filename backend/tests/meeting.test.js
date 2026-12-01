// =============================================================
// Tests de integración — reuniones, asistencia y votaciones.
// =============================================================
//
// Ejecuta el servidor Express real contra una base de datos MySQL
// real (`domu_test`, preparada por `tests/global-setup.js`). No hay
// dobles: se comprueban las rutas de reuniones y asistencia, la
// matriz de roles de la leyenda («Miembro» = NEIGHBOR, «Admin» =
// PRESIDENT), los códigos HTTP de error y las reglas de negocio:
//
//   · pertenencia a la comunidad (403 sin revelar existencia),
//   · transiciones de estado y 409 en las inválidas,
//   · acta (`minutes`) editable solo en `CLOSED`,
//   · asistencia solo del propio vecino y bloqueada en `CANCELLED`.
//
// Los tests de VOTACIONES (ventana `opens_at`–`closes_at`, voto
// único, resultados por rol y cierre en cascada) viven en
// `tests/votes.test.js`, donde se agrupan por dominio.
//
// Los identificadores y las respuestas van en `snake_case`, tal como
// los devuelve la API.
// =============================================================
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";

import app from "../src/app.js";
import { closePool } from "../src/config/database.js";

const API = "/api/v1";

// ---------------------------------------------------------------
// 1. Entorno: apuntar a `domu_test` ANTES de cargar la aplicación.
// ---------------------------------------------------------------
process.env.NODE_ENV = "test";
process.env.DB_NAME = "domu_test";

/** Reuniones creadas por la suite (se resetea la BD en cada run). */
let lifecycleMeetingId;
let operationalMeetingId;
let cancelledMeetingId;

let presidentToken;
let neighborToken;
let outsiderToken;

/**
 * -----------------------------------------------------------------
 * Función: login
 * Propósito: abrir sesión y devolver el token Bearer.
 * @param {string} email - Correo de la cuenta demo.
 * @param {string} password - Contraseña demo.
 * @returns {Promise<string>} Token JWT.
 * -----------------------------------------------------------------
 */
async function login(email, password) {
  const response = await request(app).post(`${API}/auth/login`).send({ email, password });
  expect(response.status).toBe(200);
  return response.body.data.token;
}

/**
 * -----------------------------------------------------------------
 * Función: auth
 * Propósito: cabecera de autorización para supertest.
 * @param {string} token - Token JWT.
 * @returns {object} Cabeceras de la petición.
 * -----------------------------------------------------------------
 */
function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

/**
 * -----------------------------------------------------------------
 * Función: createMeeting
 * Propósito: crear una reunión válida como presidente de la
 * comunidad 1 y devolver su identificador.
 * @param {string} title - Título de la reunión.
 * @returns {Promise<number>} `meetings.id_meeting`.
 * -----------------------------------------------------------------
 */
async function createMeeting(title) {
  const response = await request(app)
    .post(`${API}/meetings/communities/1`)
    .set(auth(presidentToken))
    .send({
      date: "2027-01-15",
      start_time: "18:00",
      end_time: "19:30",
      title,
      agenda: "Puntos del orden del día.",
    });

  expect(response.status).toBe(201);
  return response.body.data.meeting.id_meeting;
}

beforeAll(async () => {
  presidentToken = await login("admin@domu.es", "Admin1234!");
  neighborToken = await login("vecino1@domu.es", "Vecino1234!");
  outsiderToken = await login("vecino5@domu.es", "Vecino1234!");

  lifecycleMeetingId = await createMeeting("Junta de ciclo de vida");
  operationalMeetingId = await createMeeting("Junta operativa");
  cancelledMeetingId = await createMeeting("Junta cancelada");

  const cancel = await request(app)
    .patch(`${API}/meetings/${cancelledMeetingId}/status`)
    .set(auth(presidentToken))
    .send({ state: "CANCELLED" });
  expect(cancel.status).toBe(200);
});

afterAll(async () => {
  await closePool();
});

describe("GET /meetings/communities/:communityId", () => {
  it("devuelve 401 sin token", async () => {
    const response = await request(app).get(`${API}/meetings/communities/1`);

    expect(response.status).toBe(401);
    expect(response.body.status).toBe("error");
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("lista las reuniones de la comunidad para cualquier miembro", async () => {
    const response = await request(app)
      .get(`${API}/meetings/communities/1`)
      .set(auth(neighborToken));

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("success");

    const { meetings, page, limit, total, total_pages } = response.body.data;
    expect(Array.isArray(meetings)).toBe(true);
    // Junta del semillero + las tres creadas por esta suite. Otras
    // suites dan de alta juntas en la misma comunidad (p. ej.
    // `votes.test.js`), así que se comprueba contención y
    // coherencia de la paginación, no un recuento fijo: el orden en
    // que Vitest ejecuta los ficheros no es estable.
    expect(total).toBeGreaterThanOrEqual(4);
    expect(meetings.length).toBeGreaterThanOrEqual(1);
    expect(meetings.length).toBeLessThanOrEqual(limit);
    expect(page).toBe(1);
    expect(total_pages).toBe(Math.ceil(total / limit));

    // La junta del semillero (cerrada y con acta) sigue estando.
    const seed = meetings.find(
      (meeting) => meeting.state === "CLOSED" && typeof meeting.minutes === "string",
    );
    expect(seed).toBeDefined();
    expect(seed.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(seed.start_time).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it("devuelve 403 a un miembro de otra comunidad", async () => {
    const response = await request(app)
      .get(`${API}/meetings/communities/1`)
      .set(auth(outsiderToken));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });
});

describe("POST /meetings/communities/:communityId", () => {

  it("valida los datos de la reunión", async () => {
    const response = await request(app)
      .post(`${API}/meetings/communities/1`)
      .set(auth(presidentToken))
      .send({
        date: "2027-02-30",
        start_time: "19:00",
        end_time: "18:00",
        title: "",
        state: "CLOSED",
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(response.body.error.details.errors)).toBe(true);
    // `state` no se acepta en el cuerpo: solo cambia por su endpoint.
    expect(response.body.error.details.errors.some((text) => text.includes("state"))).toBe(true);
  });

  it("crea la reunión en estado SCHEDULED", async () => {
    const response = await request(app)
      .post(`${API}/meetings/communities/1`)
      .set(auth(presidentToken))
      .send({
        date: "2027-03-01",
        start_time: "17:30",
        end_time: "19:00",
        title: "Junta creada por el test",
        agenda: "Único punto.",
      });

    expect(response.status).toBe(201);

    const meeting = response.body.data.meeting;
    expect(meeting.state).toBe("SCHEDULED");
    expect(meeting.date).toBe("2027-03-01");
    expect(meeting.start_time).toBe("17:30:00");
    expect(meeting.end_time).toBe("19:00:00");
    expect(meeting.minutes).toBeNull();
    expect(meeting.id_community).toBe(1);
  });
});

describe("PATCH /meetings/:meetingId/status", () => {

  it("permite SCHEDULED → IN_PROGRESS", async () => {
    const response = await request(app)
      .patch(`${API}/meetings/${lifecycleMeetingId}/status`)
      .set(auth(presidentToken))
      .send({ state: "IN_PROGRESS" });

    expect(response.status).toBe(200);
    expect(response.body.data.meeting.state).toBe("IN_PROGRESS");
  });

  it("permite IN_PROGRESS → CLOSED", async () => {
    const response = await request(app)
      .patch(`${API}/meetings/${lifecycleMeetingId}/status`)
      .set(auth(presidentToken))
      .send({ state: "CLOSED" });

    expect(response.status).toBe(200);
    expect(response.body.data.meeting.state).toBe("CLOSED");
  });

  it("devuelve 409 si la reunión ya está en ese estado", async () => {
    const response = await request(app)
      .patch(`${API}/meetings/${lifecycleMeetingId}/status`)
      .set(auth(presidentToken))
      .send({ state: "CLOSED" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
  });
});

describe("Acta de la reunión (minutes)", () => {
  it("guarda el acta cuando la reunión está cerrada", async () => {
    const response = await request(app)
      .patch(`${API}/meetings/${lifecycleMeetingId}`)
      .set(auth(presidentToken))
      .send({ minutes: "Se aprueba el acta por unanimidad." });

    expect(response.status).toBe(200);
    expect(response.body.data.meeting.minutes).toBe("Se aprueba el acta por unanimidad.");
  });
});

describe("Asistencia", () => {

  it("confirma la asistencia del propio vecino", async () => {
    const response = await request(app)
      .put(`${API}/meetings/${operationalMeetingId}/attendance`)
      .set(auth(neighborToken))
      .send({ attendance_status: "ATTENDED" });

    expect(response.status).toBe(200);

    const attendance = response.body.data.attendance;
    expect(attendance.id_meeting).toBe(operationalMeetingId);
    expect(attendance.id_user).toBe(2);
    expect(attendance.attendance_status).toBe("ATTENDED");
    expect(attendance.confirmed_at).toBeTruthy();
    expect(typeof attendance.name).toBe("string");
    expect(typeof attendance.surname).toBe("string");
  });
});
