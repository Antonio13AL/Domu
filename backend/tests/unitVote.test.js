// =============================================================
// Tests unitarios de votaciones: `voteController` → `voteService`
// con `VoteRepository`, `MeetingRepository` y `MembershipService`
// simulados (sin MySQL).
// =============================================================
//
// Nivel: unitario — ciclo completo de la máquina de estados
// (DRAFT → OPEN → CLOSED), ventana de votación, voto único del
// vecino y visibilidad de resultados por rol. Las fechas relativas
// al reloj se calculan en tiempo de ejecución.
// =============================================================

import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "../src/utils/AppError.js";

const mocks = vi.hoisted(() => ({
  voteRepo: {
    countByMeetingId: vi.fn(),
    listByMeetingId: vi.fn(),
    findByIdWithMeeting: vi.fn(),
    createVote: vi.fn(),
    updateVote: vi.fn(),
    changeVoteStatus: vi.fn(),
    findResponse: vi.fn(),
    createResponse: vi.fn(),
    countResponsesByVote: vi.fn(),
  },
  meetingRepo: {
    findById: vi.fn(),
  },
  membership: {
    assertCommunityMember: vi.fn(),
    assertPresident: vi.fn(),
  },
}));

// Los tres módulos de infraestructura se sustituyen por dobles: el
// constructor de cada clase devuelve el mock compartido, así el
// controlador nunca toca MySQL y cada test decide qué rama simular.
vi.mock("../src/repositories/voteRepository.js", () => ({
  VoteRepository: class {
    constructor() {
      return mocks.voteRepo;
    }
  },
}));

vi.mock("../src/repositories/meetingRepository.js", () => ({
  MeetingRepository: class {
    constructor() {
      return mocks.meetingRepo;
    }
  },
}));

vi.mock("../src/services/membershipService.js", () => ({
  MembershipService: class {
    constructor() {
      return mocks.membership;
    }
  },
}));

const { VoteController } = await import("../src/controllers/voteController.js");

/** Marca temporal relativa al reloj real (con hora UTC de la BD). */
function marca(offsetMs) {
  return new Date(Date.now() + offsetMs).toISOString().slice(0, 19).replace("T", " ");
}

// Unidad de tiempo de las pruebas (1 h) y reunión de referencia en
// estado SCHEDULED, el único desde el que admite votaciones el servicio.
const HORA = 3_600_000; // 1 h
const REUNION = { id_meeting: 4, id_community: 1, state: "SCHEDULED" };

// Votación en DRAFT sin ventana abierta: es el estado de partida que
// devuelven los mocks salvo que un test lo pise con un spread.
const VOTO = {
  id_vote: 9,
  id_community: 1,
  id_meeting: 4,
  created_by: 1,
  title: "Ampliación del parque",
  description: null,
  status: "DRAFT",
  opens_at: null,
  closes_at: null,
  meeting_state: "SCHEDULED",
  created_at: "2026-12-01 10:00:00",
  updated_at: "2026-12-01 10:00:00",
};

// Camino feliz por defecto de todos los mocks (reunión activa, voto
// DRAFT sin respuestas, miembro NEIGHBOR): cada test solo pisa las
// ramas que necesita, sin arrastrar estado de los anteriores.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.meetingRepo.findById.mockResolvedValue(REUNION);
  mocks.voteRepo.countByMeetingId.mockResolvedValue(0);
  mocks.voteRepo.listByMeetingId.mockResolvedValue([]);
  mocks.voteRepo.findByIdWithMeeting.mockResolvedValue(VOTO);
  mocks.voteRepo.createVote.mockResolvedValue(9);
  mocks.voteRepo.updateVote.mockResolvedValue(1);
  mocks.voteRepo.changeVoteStatus.mockResolvedValue(1);
  mocks.voteRepo.findResponse.mockResolvedValue(null);
  mocks.voteRepo.createResponse.mockResolvedValue(1);
  mocks.voteRepo.countResponsesByVote.mockResolvedValue([]);
  // Comportamiento real de la comprobación de membresía/rol.
  mocks.membership.assertCommunityMember.mockImplementation(async (requesterId, communityId) => ({
    id_user: requesterId,
    id_community: communityId,
    role: "NEIGHBOR",
  }));
  mocks.membership.assertPresident.mockImplementation((user) => {
    if (user.role !== "PRESIDENT") {
      throw AppError.forbidden("No tiene permisos para realizar esta operación.");
    }
  });
});

// Respuesta HTTP simulada: `status` devuelve la propia `res` para que
// el controlador pueda encadenar `res.status(201).json(...)`.
function createRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

// Crea un controlador y una petición/res simulados. Por defecto
// simula al vecino id 7, el mismo que devuelve el mock de membresía,
// salvo que el test indique otro usuario.
function createHarness({ params = {}, query = {}, body = {}, user } = {}) {
  const controller = new VoteController();
  const req = { params, query, body, user: user ?? { id: 7, role: "NEIGHBOR" } };
  const res = createRes();
  const next = vi.fn();
  return { controller, req, res, next };
}

/** Resuelve `assertCommunityMember` como presidente. */
function comoPresidente() {
  mocks.membership.assertCommunityMember.mockResolvedValue({
    id_user: 1,
    id_community: 1,
    role: "PRESIDENT",
  });
}

// ===============================================================
// Lectura de votaciones: listado paginado de una reunión y detalle
// de una votación, con los errores de acceso (404/400/403).
describe("vote — listado y detalle", () => {
  // Encadena el caso feliz con los cuatro caminos de error; fija el
  // orden de las guardas (id → reunión → pertenencia → voto).
  it("lista votaciones con paginación y gestiona 404/400/403", async () => {
    mocks.voteRepo.countByMeetingId.mockResolvedValue(1);
    mocks.voteRepo.listByMeetingId.mockResolvedValue([VOTO]);
    const lista = createHarness({
      params: { meetingId: "4" },
      query: { sort: "title", order: "asc" },
      user: { id: 1, role: "PRESIDENT" },
    });
    await lista.controller.listVotes(lista.req, lista.res, lista.next);
    expect(lista.res.status).toHaveBeenCalledWith(200);
    expect(lista.res.json.mock.calls[0][0].data).toMatchObject({
      votes: [expect.objectContaining({ id_vote: 9 })],
      total: 1,
      total_pages: 1,
    });

    // 404: reunión inexistente.
    mocks.meetingRepo.findById.mockResolvedValue(null);
    const noExiste = createHarness({ params: { meetingId: "404" } });
    await noExiste.controller.listVotes(noExiste.req, noExiste.res, noExiste.next);
    expect(noExiste.next.mock.calls[0][0]).toMatchObject({
      statusCode: 404,
      message: "La reunión solicitada no existe.",
    });

    // 400: identificador no numérico.
    const malId = createHarness({ params: { meetingId: "abc" } });
    await malId.controller.listVotes(malId.req, malId.res, malId.next);
    expect(malId.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // 403: pertenencia a comunidad.
    mocks.meetingRepo.findById.mockResolvedValue(REUNION);
    mocks.membership.assertCommunityMember.mockRejectedValue(
      AppError.forbidden("No pertenece a esta comunidad."),
    );
    const ajeno = createHarness({ params: { meetingId: "4" } });
    await ajeno.controller.listVotes(ajeno.req, ajeno.res, ajeno.next);
    expect(ajeno.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    // Detalle: 200 sin pasar por `assertPresident` (lee cualquier miembro).
    mocks.membership.assertCommunityMember.mockImplementation(async (requesterId, communityId) => ({
      id_user: requesterId,
      id_community: communityId,
      role: "NEIGHBOR",
    }));
    const detalle = createHarness({ params: { voteId: "9" } });
    await detalle.controller.getVote(detalle.req, detalle.res, detalle.next);
    expect(detalle.res.status).toHaveBeenCalledWith(200);
    expect(mocks.membership.assertPresident).not.toHaveBeenCalled();

    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue(null);
    const votoInexistente = createHarness({ params: { voteId: "404" } });
    await votoInexistente.controller.getVote(votoInexistente.req, votoInexistente.res, votoInexistente.next);
    expect(votoInexistente.next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });

    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue(VOTO);
    mocks.membership.assertCommunityMember.mockRejectedValue(AppError.forbidden("."));
    const votoAjeno = createHarness({ params: { voteId: "9" } });
    await votoAjeno.controller.getVote(votoAjeno.req, votoAjeno.res, votoAjeno.next);
    expect(votoAjeno.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });
  });
});

// ===============================================================
// Alta de votaciones: solo presidente, modelo válido y reunión en
// estado que admita votaciones.
describe("vote — alta", () => {
  // Camino feliz: nace en DRAFT con la ventana tal cual la envió el
  // presidente y sin pasar por `next` (ningún error propagado).
  it("crea una votación en DRAFT con ventana y responde 201", async () => {
    comoPresidente();
    const { controller, req, res, next } = createHarness({
      params: { meetingId: "4" },
      body: {
        title: "Parque infantil",
        description: "Presupuesto",
        opens_at: marca(HORA * 24),
        closes_at: marca(HORA * 48),
      },
      user: { id: 1, role: "PRESIDENT" },
    });
    await controller.createVote(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(mocks.voteRepo.createVote).toHaveBeenCalledWith(
      expect.objectContaining({
        idMeeting: 4,
        createdBy: 1,
        title: "Parque infantil",
        opensAt: marca(HORA * 24),
      }),
    );
    expect(res.json.mock.calls[0][0].data.vote).toMatchObject({ id_vote: 9, status: "DRAFT" });
  });

  // Tres barreras independientes: rol (403), validación del modelo
  // (400) y estado de la reunión (409).
  it("bloquea el alta a vecinos, con datos inválidos o en reunión no activa", async () => {
    // 403: solo el presidente crea votaciones (mock por defecto: NEIGHBOR).
    const vecino = createHarness({
      params: { meetingId: "4" },
      body: { title: "T" },
      user: { id: 7, role: "NEIGHBOR" },
    });
    await vecino.controller.createVote(vecino.req, vecino.res, vecino.next);
    expect(vecino.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    // 400: validación del modelo (título ausente y ventana incompleta).
    comoPresidente();
    const invalido = createHarness({
      params: { meetingId: "4" },
      body: { opens_at: marca(HORA) },
      user: { id: 1, role: "PRESIDENT" },
    });
    await invalido.controller.createVote(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      message: "Los datos de la votación no son válidos.",
    });

    // 409: la reunión está cancelada o cerrada.
    mocks.meetingRepo.findById.mockResolvedValue({ ...REUNION, state: "CANCELLED" });
    const cerrada = createHarness({
      params: { meetingId: "4" },
      body: { title: "T" },
      user: { id: 1, role: "PRESIDENT" },
    });
    await cerrada.controller.createVote(cerrada.req, cerrada.res, cerrada.next);
    expect(cerrada.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "Solo se admiten votaciones en reuniones programadas o en curso.",
    });
  });
});

// ===============================================================
// Edición restringida al borrador (DRAFT) y coherencia de la ventana
// de votación (pareja de fechas e inversión de orden).
describe("vote — edición (solo DRAFT)", () => {
  // Camino feliz: el título llega recortado (trim) y la ventana se
  // persiste tal cual.
  it("edita título, descripción y ventana de una votación en DRAFT", async () => {
    comoPresidente();
    const { controller, req, res, next } = createHarness({
      params: { voteId: "9" },
      body: {
        title: "  Parque infantil  ",
        description: "Nueva redacción",
        opens_at: marca(HORA * 24),
        closes_at: marca(HORA * 48),
      },
      user: { id: 1, role: "PRESIDENT" },
    });
    await controller.updateVote(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(mocks.voteRepo.updateVote).toHaveBeenCalledWith(9, {
      title: "Parque infantil",
      description: "Nueva redacción",
      opens_at: marca(HORA * 24),
      closes_at: marca(HORA * 48),
    });
  });

  // Cuatro rechazos con su mensaje concreto, para que el cliente
  // pueda mostrar al presidente exactamente qué corregir.
  it("bloquea la edición fuera de DRAFT, con datos inválidos o con ventanas incoherentes", async () => {
    comoPresidente();
    const presidente = { id: 1, role: "PRESIDENT" };

    // 409: solo se edita en DRAFT.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({ ...VOTO, status: "OPEN" });
    const abierto = createHarness({
      params: { voteId: "9" },
      body: { title: "X" },
      user: presidente,
    });
    await abierto.controller.updateVote(abierto.req, abierto.res, abierto.next);
    expect(abierto.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "La votación solo puede editarse mientras está en DRAFT.",
    });

    // 400: validación del modelo.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue(VOTO);
    const invalido = createHarness({
      params: { voteId: "9" },
      body: { title: "" },
      user: presidente,
    });
    await invalido.controller.updateVote(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // 400: se indica solo una mitad de la ventana (la votación no tiene ninguna).
    const mitad = createHarness({
      params: { voteId: "9" },
      body: { opens_at: marca(HORA) },
      user: presidente,
    });
    await mitad.controller.updateVote(mitad.req, mitad.res, mitad.next);
    expect(mitad.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      message: "opens_at y closes_at deben indicarse juntos.",
    });

    // 400: apertura posterior al cierre.
    const invertida = createHarness({
      params: { voteId: "9" },
      body: { opens_at: marca(HORA * 48), closes_at: marca(HORA * 24) },
      user: presidente,
    });
    await invertida.controller.updateVote(invertida.req, invertida.res, invertida.next);
    expect(invertida.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      message: "opens_at debe ser anterior a closes_at.",
    });
  });
});

// ===============================================================
// Transiciones DRAFT → OPEN → CLOSED: legales y todas las condiciones
// que deben impedir cada salto (ventana, reunión, estado previo).
describe("vote — máquina de estados", () => {
  // Transición legal: DRAFT con ventana ya abierta y reunión activa.
  it("abre una votación DRAFT con ventana y reunión activa", async () => {
    comoPresidente();
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      opens_at: marca(-HORA),
      closes_at: marca(HORA * 24),
    });
    const { controller, req, res, next } = createHarness({
      params: { voteId: "9" },
      body: { status: "OPEN" },
      user: { id: 1, role: "PRESIDENT" },
    });
    await controller.changeVoteStatus(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(mocks.voteRepo.changeVoteStatus).toHaveBeenCalledWith(9, "OPEN");
  });

  // Barrido de la máquina de estados: cada rama inválida con su
  // código y mensaje (idempotencia, salto prohibido, enum, ventana).
  it("cierra una votación OPEN y rechaza transiciones inválidas o prematuras", async () => {
    comoPresidente();
    const presidente = { id: 1, role: "PRESIDENT" };

    // Cierre → 200.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({ ...VOTO, status: "OPEN" });
    const cerrar = createHarness({
      params: { voteId: "9" },
      body: { status: "CLOSED" },
      user: presidente,
    });
    await cerrar.controller.changeVoteStatus(cerrar.req, cerrar.res, cerrar.next);
    expect(cerrar.res.status).toHaveBeenCalledWith(200);

    // 409: ya está en ese estado.
    const identico = createHarness({
      params: { voteId: "9" },
      body: { status: "OPEN" },
      user: presidente,
    });
    await identico.controller.changeVoteStatus(identico.req, identico.res, identico.next);
    expect(identico.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "La votación ya está en ese estado.",
    });

    // 409: DRAFT → CLOSED no está permitido.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue(VOTO);
    const salto = createHarness({
      params: { voteId: "9" },
      body: { status: "CLOSED" },
      user: presidente,
    });
    await salto.controller.changeVoteStatus(salto.req, salto.res, salto.next);
    expect(salto.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "No se puede pasar de DRAFT a CLOSED.",
    });

    // 400: estado fuera del enum.
    const invalido = createHarness({
      params: { voteId: "9" },
      body: { status: "ARCHIVED" },
      user: presidente,
    });
    await invalido.controller.changeVoteStatus(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // 400: abrir sin ventana.
    const sinVentana = createHarness({
      params: { voteId: "9" },
      body: { status: "OPEN" },
      user: presidente,
    });
    await sinVentana.controller.changeVoteStatus(sinVentana.req, sinVentana.res, sinVentana.next);
    expect(sinVentana.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      message: expect.stringContaining("opens_at y closes_at antes de abrirse"),
    });

    // 409: la reunión ya no está activa.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      opens_at: marca(-HORA),
      closes_at: marca(HORA),
      meeting_state: "CLOSED",
    });
    const reunionCerrada = createHarness({
      params: { voteId: "9" },
      body: { status: "OPEN" },
      user: presidente,
    });
    await reunionCerrada.controller.changeVoteStatus(
      reunionCerrada.req,
      reunionCerrada.res,
      reunionCerrada.next,
    );
    expect(reunionCerrada.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    // 409: la ventana ya terminó.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      opens_at: marca(-HORA * 48),
      closes_at: marca(-HORA),
      meeting_state: "SCHEDULED",
    });
    const caducada = createHarness({
      params: { voteId: "9" },
      body: { status: "OPEN" },
      user: presidente,
    });
    await caducada.controller.changeVoteStatus(caducada.req, caducada.res, caducada.next);
    expect(caducada.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "El periodo de votación ya ha finalizado.",
    });
  });
});

// ===============================================================
// Emisión del voto del vecino: una sola respuesta por persona dentro
// de la ventana abierta.
describe("vote — emisión del voto", () => {
  // Camino feliz: `findResponse` se encadena — null (nadie ha votado
  // aún) y después la fila recién insertada que se devuelve al cliente.
  it("emite el voto del vecino y responde 201 con la respuesta", async () => {
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      status: "OPEN",
      opens_at: marca(-HORA),
      closes_at: marca(HORA),
    });
    mocks.voteRepo.findResponse
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id_vote: 9, id_user: 7, vote_option: "AGREE" });
    const { controller, req, res, next } = createHarness({
      params: { voteId: "9" },
      body: { vote_option: "AGREE" },
    });
    await controller.castVote(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(mocks.voteRepo.createResponse).toHaveBeenCalledWith(9, 7, "AGREE");
    expect(res.json.mock.calls[0][0].data.response).toMatchObject({ vote_option: "AGREE" });
  });

  // Cinco rechazos en cadena, cada uno con su mensaje: es la única
  // garantía del voto único y de que no se vote fuera de plazo.
  it("rechaza votos fuera de ventana, en votación cerrada, inválidos o repetidos", async () => {
    const { controller, next } = createHarness({ params: { voteId: "9" } });

    // 409: la votación no está abierta.
    await controller.castVote(
      { params: { voteId: "9" }, body: { vote_option: "AGREE" }, user: { id: 7 } },
      createRes(),
      next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "La votación no está abierta.",
    });

    // 400: opción fuera del enum.
    const { controller: c2, next: n2 } = createHarness({ params: { voteId: "9" } });
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      status: "OPEN",
      opens_at: marca(-HORA),
      closes_at: marca(HORA),
    });
    await c2.castVote(
      { params: { voteId: "9" }, body: { vote_option: "MAYBE" }, user: { id: 7 } },
      createRes(),
      n2,
    );
    expect(n2.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // 409: aún no se ha abierto la ventana.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      status: "OPEN",
      opens_at: marca(HORA),
      closes_at: marca(HORA * 24),
    });
    const { controller: c3, next: n3 } = createHarness({ params: { voteId: "9" } });
    await c3.castVote(
      { params: { voteId: "9" }, body: { vote_option: "AGREE" }, user: { id: 7 } },
      createRes(),
      n3,
    );
    expect(n3.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "La votación aún no se ha abierto.",
    });

    // 409: la ventana ya cerró y 409: voto duplicado.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      status: "OPEN",
      opens_at: marca(-HORA * 48),
      closes_at: marca(-HORA),
    });
    const { controller: c4, next: n4 } = createHarness({ params: { voteId: "9" } });
    await c4.castVote(
      { params: { voteId: "9" }, body: { vote_option: "AGREE" }, user: { id: 7 } },
      createRes(),
      n4,
    );
    expect(n4.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "El periodo de votación ha finalizado.",
    });

    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({
      ...VOTO,
      status: "OPEN",
      opens_at: null,
      closes_at: null,
    });
    mocks.voteRepo.findResponse.mockResolvedValue({ id_vote: 9, id_user: 7 });
    const { controller: c5, next: n5 } = createHarness({ params: { voteId: "9" } });
    await c5.castVote(
      { params: { voteId: "9" }, body: { vote_option: "AGREE" }, user: { id: 7 } },
      createRes(),
      n5,
    );
    expect(n5.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "Ya ha emitido su voto en esta votación.",
    });
  });
});

// ===============================================================
// Resultados: visibilidad por rol (presidente siempre, vecino solo
// tras el cierre) y recuento por opción.
describe("vote — resultados", () => {
  // Recuento: el mock trae una opción desconocida (99) que debe
  // ignorarse, y DISAGREE no aparece en las filas pero sí en el total:
  // el mapa final se rellena con 0 para las tres opciones del enum.
  it("entrega resultados al presidente y al vecino tras el cierre, con recuento por opción", async () => {
    mocks.voteRepo.countResponsesByVote.mockResolvedValue([
      { vote_option: "AGREE", total: 4 },
      { vote_option: "NULL", total: 1 },
      { vote_option: "DESCONOCIDA", total: 99 }, // se ignora
    ]);

    // Presidente con la votación OPEN → 200.
    comoPresidente();
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({ ...VOTO, status: "OPEN" });
    const presidente = createHarness({ params: { voteId: "9" }, user: { id: 1 } });
    await presidente.controller.getResults(presidente.req, presidente.res, presidente.next);
    expect(presidente.res.status).toHaveBeenCalledWith(200);
    expect(presidente.res.json.mock.calls[0][0].data).toMatchObject({
      results: { AGREE: 4, DISAGREE: 0, NULL: 1 },
      total_responses: 5,
    });

    // Vecino con la votación OPEN → 403 (vuelve el rol por defecto).
    mocks.membership.assertCommunityMember.mockImplementation(async (requesterId, communityId) => ({
      id_user: requesterId,
      id_community: communityId,
      role: "NEIGHBOR",
    }));
    const vecino = createHarness({ params: { voteId: "9" }, user: { id: 7 } });
    await vecino.controller.getResults(vecino.req, vecino.res, vecino.next);
    expect(vecino.next.mock.calls[0][0]).toMatchObject({
      statusCode: 403,
      message: "Los resultados solo están disponibles cuando la votación está cerrada.",
    });

    // Vecino con la votación CLOSED → 200.
    mocks.voteRepo.findByIdWithMeeting.mockResolvedValue({ ...VOTO, status: "CLOSED" });
    const cerrada = createHarness({ params: { voteId: "9" }, user: { id: 7 } });
    await cerrada.controller.getResults(cerrada.req, cerrada.res, cerrada.next);
    expect(cerrada.res.status).toHaveBeenCalledWith(200);
    expect(cerrada.res.json.mock.calls[0][0].data.vote.status).toBe("CLOSED");
  });
});
