// =============================================================
// Tests unitarios de reservas: `bookingController` →
// `bookingService` con `BookingRepository` y `MembershipService`
// simulados (sin MySQL).
// =============================================================
//
// Nivel: unitario — se cubren alta, disponibilidad, listado con
// filtros, edición con detección de solapamientos y máquina de
// estados, invocando los controladores con `req`/`res`/`next`
// simulados.
// =============================================================

import { beforeEach, describe, expect, it, vi } from "vitest";

// Instancia única compartida entre el servicio y estos tests.
const mocks = vi.hoisted(() => ({
  repo: {
    countByCommunity: vi.fn(),
    findByCommunityId: vi.fn(),
    findById: vi.fn(),
    findAvailability: vi.fn(),
    createWithOverlapCheck: vi.fn(),
    updateWithOverlapCheck: vi.fn(),
    changeStatus: vi.fn(),
  },
  membership: {
    assertCommunityMember: vi.fn(),
  },
}));

// Sustituye el repositorio real: el servicio siempre recibe el doble.
// Además se reexporta `BOOKING_SORT_FIELDS` (congelado) porque
// `bookingService` lo importa para validar el parámetro `sort`; sin
// esa exportación el import del módulo mockeado fallaría.
vi.mock("../src/repositories/bookingRepository.js", () => ({
  BOOKING_SORT_FIELDS: Object.freeze(["booking_date", "start_time", "created_at", "status"]),
  BookingRepository: class {
    constructor() {
      return mocks.repo;
    }
  },
}));

// Sustituye el control de pertenencia a la comunidad: el servicio lo
// invoca antes de tocar la BD, y aquí basta simular "sí, es miembro".
vi.mock("../src/services/membershipService.js", () => ({
  MembershipService: class {
    constructor() {
      return mocks.membership;
    }
  },
}));

const { BookingController } = await import("../src/controllers/bookingController.js");

// Fecha dinámica dentro de la ventana de antelación (hoy + 1 día).
const MANANA = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

// Fila tal y como la devuelve MySQL (fecha con hora, estado PENDING,
// autor id 7). Es el resultado por defecto de `findById` y su `id_user`
// coincide con el usuario por defecto del harness: por eso "el dueño"
// es la rama que se activa sin configurar nada.
const ROW = {
  id_booking: 5,
  id_community: 1,
  id_user: 7,
  space_name: "Sala de actos",
  booking_date: `${MANANA} 00:00:00`,
  start_time: "10:00:00",
  end_time: "11:00:00",
  status: "PENDING",
  notes: "Reunión",
  reviewed_by: null,
  reviewed_at: null,
  created_at: "2026-12-01 09:00:00",
  updated_at: "2026-12-01 09:00:00",
};

// Cuerpo de alta en formato de API: horas "HH:MM" sin segundos; el
// controlador debe normalizarlas a "HH:MM:00" antes de llamar al repo.
const CUERPO_ALTA = {
  space_name: "Sala de actos",
  booking_date: MANANA,
  start_time: "10:00",
  end_time: "11:00",
  notes: "Reunión",
};

// Camino feliz por defecto para todos los mocks (sin solapes, miembro
// NEIGHBOR id 7): cada test solo pisa las ramas que necesita y así no
// arrastra el estado de un test anterior.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.countByCommunity.mockResolvedValue(0);
  mocks.repo.findByCommunityId.mockResolvedValue([]);
  mocks.repo.findById.mockResolvedValue(ROW);
  mocks.repo.findAvailability.mockResolvedValue([]);
  mocks.repo.createWithOverlapCheck.mockResolvedValue({ idBooking: 5, conflicts: [] });
  mocks.repo.updateWithOverlapCheck.mockResolvedValue({ updated: 1, conflicts: [] });
  mocks.repo.changeStatus.mockResolvedValue(1);
  mocks.membership.assertCommunityMember.mockResolvedValue({ id: 7, role: "NEIGHBOR" });
});

/** Respuesta HTTP simulada completa (status → json encadenados). */
function createRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

/** Crea un controlador y una petición/res simulados. */
// Por defecto simula al vecino id 7, el mismo que es dueño de ROW:
// así la rama "dueño" es la que arranca en cada test.
function createHarness({ params = {}, query = {}, body = {}, user } = {}) {
  const controller = new BookingController();
  const req = {
    params,
    query,
    body,
    user: user ?? { id: 7, role: "NEIGHBOR" },
  };
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  const next = vi.fn();
  return { controller, req, res, next };
}

// ===============================================================
// Listado con filtros/paginación y consulta de disponibilidad de un
// espacio: normalización de la query y validación de sus parámetros.
describe("booking — listado y disponibilidad", () => {
  // Camino feliz: la query llega saneada al repo (trim de `space_name`,
  // `id_user` a número, offset calculado) y la paginación cuadra.
  it("lista con filtros válidos, paginación y respuestas 200", async () => {
    mocks.repo.countByCommunity.mockResolvedValue(1);
    mocks.repo.findByCommunityId.mockResolvedValue([ROW]);

    const { controller, req, res, next } = createHarness({
      params: { communityId: "1" },
      query: {
        page: "1",
        limit: "10",
        sort: "start_time",
        order: "desc",
        status: "PENDING",
        date_from: MANANA,
        space_name: " Sala de actos ",
        id_user: "7",
        search: "actos",
      },
      user: { id: 7, role: "PRESIDENT" },
    });
    await controller.list(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    const data = res.json.mock.calls[0][0].data;
    expect(data.bookings).toHaveLength(1);
    expect(data).toMatchObject({ page: 1, limit: 10, total: 1, total_pages: 1 });
    expect(mocks.membership.assertCommunityMember).toHaveBeenCalledWith(7, 1);
    expect(mocks.repo.findByCommunityId).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        limit: 10,
        offset: 0,
        sort: "start_time",
        order: "desc",
        status: "PENDING",
        space_name: "Sala de actos",
        id_user: 7,
        search: "actos",
      }),
    );
  });

  // Cada filtro inválido debe fallar con VALIDATION_ERROR apuntando al
  // campo culpable, sin llegar nunca a la BD.
  it("rechaza con 400 los filtros de listado inválidos", async () => {
    const { controller, next } = createHarness({ params: { communityId: "1" } });

    // Filtro de estado fuera del enum.
    await controller.list(
      { params: { communityId: "1" }, query: { status: "OTRO" }, user: { id: 7 } },
      createRes(),
      next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      details: { field: "status" },
    });

    // Fecha de filtro inválida.
    const { controller: c2, next: n2 } = createHarness({ params: { communityId: "1" } });
    await c2.list(
      { params: { communityId: "1" }, query: { date_from: "03/12/2026" }, user: { id: 7 } },
      createRes(),
      n2,
    );
    expect(n2.mock.calls[0][0].message).toContain("date_from debe ser una fecha válida");

    // `space_name` demasiado largo (se lanza antes de llegar a `id_user`).
    const { controller: c3, next: n3 } = createHarness({ params: { communityId: "1" } });
    await c3.list(
      {
        params: { communityId: "1" },
        query: { space_name: "x".repeat(101) },
        user: { id: 7 },
      },
      createRes(),
      n3,
    );
    expect(n3.mock.calls[0][0].message).toContain(
      "space_name no puede superar los 100 caracteres",
    );

    // `id_user` no numérico.
    const { controller: c4, next: n4 } = createHarness({ params: { communityId: "1" } });
    await c4.list(
      { params: { communityId: "1" }, query: { id_user: "abc" }, user: { id: 7 } },
      createRes(),
      n4,
    );
    expect(n4.mock.calls[0][0].message).toContain("id_user no es válido");
  });

  // Ocupación de un espacio: normaliza `exclude_booking_id` a número y
  // acumula todos los errores de parámetros en un solo 400.
  it("devuelve la disponibilidad de un espacio y valida sus parámetros", async () => {
    mocks.repo.findAvailability.mockResolvedValue([
      { id_booking: 8, start_time: "12:00:00", end_time: "13:00:00", status: "CONFIRMED" },
    ]);
    const { controller, req, res, next } = createHarness({
      params: { communityId: "1" },
      query: { space_name: "Sala", booking_date: MANANA, exclude_booking_id: "5" },
    });
    await controller.getAvailability(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data.availability).toEqual({
      space_name: "Sala",
      booking_date: MANANA,
      occupied: [{ id_booking: 8, start_time: "12:00:00", end_time: "13:00:00", status: "CONFIRMED" }],
    });
    expect(mocks.repo.findAvailability).toHaveBeenCalledWith({
      communityId: 1,
      spaceName: "Sala",
      bookingDate: MANANA,
      excludeBookingId: 5,
    });

    // Parámetros inválidos → 400 con todos los errores acumulados.
    const { controller: c2, next: n2 } = createHarness({ params: { communityId: "1" } });
    await c2.getAvailability(
      { params: { communityId: "1" }, query: { booking_date: "mala" }, user: { id: 7 } },
      createRes(),
      n2,
    );
    expect(n2.mock.calls[0][0].message).toContain("space_name es obligatorio");
    expect(n2.mock.calls[0][0].message).toContain("booking_date debe ser una fecha válida");
  });
});

// ===============================================================
// Alta de reserva: creación con proyección pública y bloqueos
// (validación del modelo y solape de franja devuelto por la BD).
describe("booking — alta", () => {
  // Camino feliz: 201 con solo los campos seguros del contrato y el
  // repo llamado con la franja ya normalizada a segundos.
  it("crea una reserva y responde 201 con la proyección segura", async () => {
    const { controller, req, res, next } = createHarness({
      params: { communityId: "1" },
      body: CUERPO_ALTA,
    });
    await controller.create(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0].data.booking).toMatchObject({
      id_booking: 5,
      status: "PENDING",
      booking_date: MANANA,
    });
    expect(mocks.repo.createWithOverlapCheck).toHaveBeenCalledWith(
      expect.objectContaining({ idCommunity: 1, idUser: 7, startTime: "10:00:00", endTime: "11:00:00" }),
    );
    expect(mocks.repo.findById).toHaveBeenCalledWith(5);
  });

  // Dos rechazos del alta en cadena: validación previa del modelo
  // (400) y solape devuelto por la BD (409), con y sin franja concreta.
  it("acumula errores de validación del modelo (400) y conflicto de franja (409)", async () => {
    // 400: datos incompletos según BookingModel.
    const { controller, next } = createHarness({
      params: { communityId: "1" },
      body: { space_name: "Sala" },
    });
    await controller.create(
      { params: { communityId: "1" }, body: { space_name: "Sala" }, user: { id: 7 } },
      createRes(),
      next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400, code: "VALIDATION_ERROR" });
    expect(next.mock.calls[0][0].message).toContain("fecha de reserva");

    // 409: solape devuelto por la base (con franja del primer conflicto).
    mocks.repo.createWithOverlapCheck.mockResolvedValue({
      idBooking: null,
      conflicts: [{ start_time: "12:00:00", end_time: "13:00:00" }],
    });
    const { controller: c2, next: n2 } = createHarness({
      params: { communityId: "1" },
      body: CUERPO_ALTA,
    });
    await c2.create(
      { params: { communityId: "1" }, body: CUERPO_ALTA, user: { id: 7 } },
      createRes(),
      n2,
    );
    expect(n2.mock.calls[0][0]).toMatchObject({ statusCode: 409, code: "CONFLICT" });
    expect(n2.mock.calls[0][0].message).toContain("de 12:00:00 a 13:00:00");

    // 409 sin franja concreta → mensaje genérico.
    mocks.repo.createWithOverlapCheck.mockResolvedValue({ idBooking: null, conflicts: [] });
    const { controller: c3, next: n3 } = createHarness({
      params: { communityId: "1" },
      body: CUERPO_ALTA,
    });
    await c3.create(
      { params: { communityId: "1" }, body: CUERPO_ALTA, user: { id: 7 } },
      createRes(),
      n3,
    );
    expect(n3.mock.calls[0][0].message).toBe(
      "La franja solicitada ya está ocupada por otra reserva.",
    );
  });
});

// ===============================================================
// Detalle de una reserva: la jerarquía de guardas debe responder
// 400 (id mal formado) / 404 (no existe) / 403 (no es suya) / 200.
describe("booking — detalle y permisos", () => {
  // Cuatro escenarios en un solo test: el orden de las guardas
  // importa (un id no numérico no debe llegar a consultar la BD).
  it("devuelve 200 al dueño, 403 a un vecino ajeno, 404 inexistente y 400 si el id no es numérico", async () => {
    const { controller, req, res, next } = createHarness({ params: { bookingId: "5" } });
    await controller.getById(req, res, next);
    expect(res.status).toHaveBeenCalledWith(200);

    const { controller: c2, req: r2, next: n2 } = createHarness({
      params: { bookingId: "5" },
      user: { id: 99, role: "NEIGHBOR" }, // vecino ajeno a la reserva
    });
    await c2.getById(r2, createRes(), n2);
    expect(n2.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: "FORBIDDEN" });

    mocks.repo.findById.mockResolvedValue(null);
    const { controller: c3, req: r3, next: n3 } = createHarness({ params: { bookingId: "99" } });
    await c3.getById(r3, createRes(), n3);
    expect(n3.mock.calls[0][0]).toMatchObject({
      statusCode: 404,
      message: "La reserva solicitada no existe.",
    });

    const { controller: c4, req: r4, next: n4 } = createHarness({ params: { bookingId: "abc" } });
    await c4.getById(r4, createRes(), n4);
    expect(n4.mock.calls[0][0]).toMatchObject({ statusCode: 400, code: "VALIDATION_ERROR" });
    expect(n4.mock.calls[0][0].details).toMatchObject({ field: "bookingId", received: "abc" });
  });
});

// ===============================================================
// Edición de reservas: whitelist de campos editables y bloqueos
// (estado, solape, borrado concurrente y horas invertidas).
describe("booking — edición", () => {
  // Solo pasan al repo los campos permitidos y las horas llegan
  // normalizadas a "HH:MM:SS" (whitelist anti mass-assignment).
  it("edita todos los campos permitidos de una reserva pendiente", async () => {
    const { controller, req, res, next } = createHarness({
      params: { bookingId: "5" },
      body: {
        space_name: "Salón social",
        booking_date: MANANA,
        start_time: "18:00",
        end_time: "19:00",
        notes: "Cambio de sala",
      },
      user: { id: 7, role: "PRESIDENT" },
    });
    await controller.update(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.updateWithOverlapCheck).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingId: 5,
        spaceName: "Salón social",
        startTime: "18:00:00",
        endTime: "19:00:00",
        fields: expect.objectContaining({ notes: "Cambio de sala" }),
      }),
    );
  });

  // Cada bloqueo corta con su código: 403 (ya no es editable), 409
  // (solape), 404 (borrada entre lectura y escritura) y 400 (horas).
  it("bloquea la edición si no está pendiente, hay solape o la reserva desaparece", async () => {
    // 403: estado distinto de PENDING.
    mocks.repo.findById.mockResolvedValue({ ...ROW, status: "CONFIRMED" });
    const { controller, next } = createHarness({ params: { bookingId: "5" }, body: { notes: "x" } });
    await controller.update(
      { params: { bookingId: "5" }, body: { notes: "x" }, user: { id: 7, role: "PRESIDENT" } },
      createRes(),
      next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    // 409: solape al actualizar.
    mocks.repo.findById.mockResolvedValue(ROW);
    mocks.repo.updateWithOverlapCheck.mockResolvedValue({
      updated: 1,
      conflicts: [{ start_time: "10:30:00", end_time: "11:30:00" }],
    });
    const { controller: c2, next: n2 } = createHarness({ params: { bookingId: "5" }, body: { notes: "x" } });
    await c2.update(
      { params: { bookingId: "5" }, body: { notes: "x" }, user: { id: 7, role: "PRESIDENT" } },
      createRes(),
      n2,
    );
    expect(n2.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    // 404: la reserva se ha borrado entre la lectura y la escritura.
    mocks.repo.updateWithOverlapCheck.mockResolvedValue({ updated: 0, conflicts: [] });
    const { controller: c3, next: n3 } = createHarness({ params: { bookingId: "5" }, body: { notes: "x" } });
    await c3.update(
      { params: { bookingId: "5" }, body: { notes: "x" }, user: { id: 7, role: "PRESIDENT" } },
      createRes(),
      n3,
    );
    expect(n3.mock.calls[0][0]).toMatchObject({ statusCode: 404 });

    // 400: horas invertidas en el cuerpo de la edición.
    const { controller: c4, next: n4 } = createHarness({ params: { bookingId: "5" } });
    await c4.update(
      {
        params: { bookingId: "5" },
        body: { start_time: "11:00", end_time: "10:00" },
        user: { id: 7, role: "PRESIDENT" },
      },
      createRes(),
      n4,
    );
    expect(n4.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
    expect(n4.mock.calls[0][0].message).toContain(
      "La hora de finalización debe ser posterior a la de inicio",
    );
  });
});

// ===============================================================
// Máquina de estados de la reserva: quién puede transicionar, qué
// transiciones están permitidas y DELETE implementado como cancelación.
describe("booking — máquina de estados y borrado", () => {
  // Atribución de la revisión: el presidente deja `reviewedBy` al
  // confirmar; el autor que cancela la suya, no.
  it("el presidente confirma y el vecino cancela la suya (con y sin revisor)", async () => {
    // Presidente → CONFIRMED (queda registrado quién revisó).
    const { controller, req, res, next } = createHarness({
      params: { bookingId: "5" },
      body: { status: "CONFIRMED" },
      user: { id: 1, role: "PRESIDENT" },
    });
    await controller.changeStatus(req, res, next);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.changeStatus).toHaveBeenCalledWith(5, {
      status: "CONFIRMED",
      reviewedBy: 1,
    });

    // Vecino dueño → CANCELLED (sin revisor).
    const { controller: c2, req: r2, next: n2 } = createHarness({
      params: { bookingId: "5" },
      body: { status: "CANCELLED" },
      user: { id: 7, role: "NEIGHBOR" },
    });
    await c2.changeStatus(r2, createRes(), n2);
    expect(n2).not.toHaveBeenCalled();
    expect(mocks.repo.changeStatus).toHaveBeenCalledWith(5, {
      status: "CANCELLED",
      reviewedBy: null,
    });
  });

  // Barrido de rechazos: rol sin permisos, autoría ajena, transición
  // ilegal (CANCELLED → CONFIRMED), borrado = cancelación y enum inválido.
  it("aplica permisos, transiciones y el borrado como cancelación", async () => {
    // 403: un vecino no puede confirmar.
    const { controller, next } = createHarness({ params: { bookingId: "5" } });
    await controller.changeStatus(
      { params: { bookingId: "5" }, body: { status: "CONFIRMED" }, user: { id: 7, role: "NEIGHBOR" } },
      createRes(),
      next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    // 403: el vecino solo cancela las suyas.
    const { controller: c2, next: n2 } = createHarness({ params: { bookingId: "5" } });
    await c2.changeStatus(
      { params: { bookingId: "5" }, body: { status: "CANCELLED" }, user: { id: 8, role: "NEIGHBOR" } },
      createRes(),
      n2,
    );
    expect(n2.mock.calls[0][0].message).toContain(
      "Solo el autor o el presidente pueden gestionar esta reserva",
    );

    // 409: transición no permitida (CANCELLED → CONFIRMED).
    mocks.repo.findById.mockResolvedValue({ ...ROW, status: "CANCELLED" });
    const { controller: c3, next: n3 } = createHarness({ params: { bookingId: "5" } });
    await c3.changeStatus(
      { params: { bookingId: "5" }, body: { status: "CONFIRMED" }, user: { id: 1, role: "PRESIDENT" } },
      createRes(),
      n3,
    );
    expect(n3.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("CANCELLED → CONFIRMED"),
    });

    // DELETE → cancelación (200) con la misma máquina de estados.
    mocks.repo.findById.mockResolvedValue(ROW);
    const { controller: c4, req: r4, res: res4, next: n4 } = createHarness({
      params: { bookingId: "5" },
      user: { id: 7, role: "NEIGHBOR" },
    });
    await c4.remove(r4, res4, n4);
    expect(n4).not.toHaveBeenCalled();
    expect(res4.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.changeStatus).toHaveBeenLastCalledWith(5, {
      status: "CANCELLED",
      reviewedBy: null,
    });

    // 400: estado inválido en el cuerpo.
    const { controller: c5, next: n5 } = createHarness({ params: { bookingId: "5" } });
    await c5.changeStatus(
      { params: { bookingId: "5" }, body: { status: "PENDING" }, user: { id: 1, role: "PRESIDENT" } },
      createRes(),
      n5,
    );
    expect(n5.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
    expect(n5.mock.calls[0][0].message).toContain("CONFIRMED, CANCELLED o REJECTED");
  });
});
