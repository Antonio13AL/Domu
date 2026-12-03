// =============================================================
// Tests unitarios del panel: `dashboardController` →
// `dashboardService` con `DashboardRepository` y
// `MembershipService` simulados (sin MySQL).
// =============================================================
//
// Nivel: unitario — se invocan los controladores con `req`/`res`/
// `next` simulados; los repositorios comparten una única instancia
// mock (vía `vi.hoisted`), de modo que el servicio construido en el
// constructor del controlador usa exactamente las mismas funciones.
// =============================================================

import { beforeEach, describe, expect, it, vi } from "vitest";

// Instancia única compartida: `new DashboardRepository()` en el
// servicio devuelve SIEMPRE este objeto.
const mocks = vi.hoisted(() => ({
  repo: {
    countIssuesByStatus: vi.fn(),
    countIssuesByStatusForUser: vi.fn(),
    countBookingsByStatus: vi.fn(),
    countActiveMembersByRole: vi.fn(),
    listUpcomingMeetings: vi.fn(),
    findNextBookingForUser: vi.fn(),
    listOpenVotes: vi.fn(),
    countOpenVotesForUser: vi.fn(),
  },
  membership: {
    loadMember: vi.fn(),
  },
}));

// Doble del repositorio: cualquier `new DashboardRepository()`
// que haga el servicio devuelve `mocks.repo`.
vi.mock("../src/repositories/dashboardRepository.js", () => ({
  DashboardRepository: class {
    constructor() {
      return mocks.repo;
    }
  },
}));

// Doble de MembershipService: controla el rol y la comunidad
// del usuario sin tocar la BD.
vi.mock("../src/services/membershipService.js", () => ({
  MembershipService: class {
    constructor() {
      return mocks.membership;
    }
  },
}));

const { DashboardController } = await import("../src/controllers/dashboardController.js");
const { DashboardService } = await import("../src/services/dashboardService.js");

// Reloj fijo inyectado como `now`: las fechas del panel dejan de
// depender del día en que se ejecute la suite.
const NOW = "2026-12-03 10:00:00";

/** Restaura los valores por defecto (listas vacías) tras cada test. */
beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.countIssuesByStatus.mockResolvedValue([]);
  mocks.repo.countIssuesByStatusForUser.mockResolvedValue([]);
  mocks.repo.countBookingsByStatus.mockResolvedValue([]);
  mocks.repo.countActiveMembersByRole.mockResolvedValue([]);
  mocks.repo.listUpcomingMeetings.mockResolvedValue([]);
  mocks.repo.findNextBookingForUser.mockResolvedValue(null);
  mocks.repo.listOpenVotes.mockResolvedValue([]);
  mocks.repo.countOpenVotesForUser.mockResolvedValue(0);
  mocks.membership.loadMember.mockReset();
});

/** req/res/next simulados para llamar al controlador a mano. */
function createHarness() {
  const controller = new DashboardController();
  const req = { user: { id: 7 } };
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  const next = vi.fn();
  return { controller, req, res, next };
}

// Panel del vecino: solo sus incidencias, votos, reunión y reserva.
describe("dashboard — resumen del vecino", () => {
  // Resumen completo con datos mock: comprueba el agregado 3+2=5 y
  // que NO se consultan las vistas globales de presidente.
  it("devuelve 200 con los KPIs del vecino (incidencias abiertas, votos, reunión y reserva)", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 7, id_community: 1, role: "NEIGHBOR" });
    mocks.repo.countIssuesByStatusForUser.mockResolvedValue([
      { status: "PENDING", total: 3 },
      { status: "IN_PROGRESS", total: 2 },
      { status: "RESOLVED", total: 9 },
    ]);
    mocks.repo.countOpenVotesForUser.mockResolvedValue(2);
    mocks.repo.listUpcomingMeetings.mockResolvedValue([
      {
        id_meeting: 4,
        date: "2026-12-10 00:00:00",
        start_time: "18:00:00",
        end_time: "19:30:00",
        title: "Junta",
        state: "SCHEDULED",
      },
    ]);
    mocks.repo.findNextBookingForUser.mockResolvedValue({
      id_booking: 5,
      space_name: "Sala de actos",
      booking_date: "2026-12-11 00:00:00",
      start_time: "10:00:00",
      end_time: "11:00:00",
      status: "CONFIRMED",
    });

    const { controller, req, res, next } = createHarness();
    await controller.getSummary(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    const { summary } = res.json.mock.calls[0][0].data;
    expect(summary.role).toBe("NEIGHBOR");
    expect(summary.kpis).toEqual({
      open_issues: 5, // PENDING + IN_PROGRESS; RESOLVED no cuenta
      pending_votes: 2,
      next_meeting: expect.objectContaining({ id_meeting: 4, date: "2026-12-10" }),
      next_booking: expect.objectContaining({ id_booking: 5, booking_date: "2026-12-11" }),
    });
    // El panel del vecino solo consulta sus propias vistas.
    expect(mocks.repo.countIssuesByStatus).not.toHaveBeenCalled();
    expect(mocks.repo.listOpenVotes).not.toHaveBeenCalled();
  });

  // Sin filas próximas los campos son null (no undefined ni error)
  // y el reloj del panel se deriva de la marca `now` recibida.
  it("con listas vacías devuelve next_meeting y next_booking a null", async () => {
    mocks.membership.loadMember.mockResolvedValue({
      id: 7,
      id_user: 7,
      id_community: 1,
      role: "NEIGHBOR",
    });
    const service = new DashboardService();

    const summary = await service.getSummary(7, NOW);

    expect(summary.kpis.open_issues).toBe(0);
    expect(summary.kpis.pending_votes).toBe(0);
    expect(summary.kpis.next_meeting).toBeNull();
    expect(summary.kpis.next_booking).toBeNull();
    expect(summary.generated_at).toBe(NOW);
    // Con `now` explícito el reloj se deriva de la marca recibida.
    expect(mocks.repo.listUpcomingMeetings).toHaveBeenCalledWith(1, {
      fromDate: "2026-12-03",
      limit: 1,
    });
    expect(mocks.repo.findNextBookingForUser).toHaveBeenCalledWith(1, 7, {
      fromDate: "2026-12-03",
      nowTime: "10:00:00",
    });
  });
});

// Panel del presidente: agregados globales y desgloses con ceros
// de relleno.
describe("dashboard — resumen del presidente", () => {
  // Los estados sin filas aparecen como 0 (no como undefined) para
  // que el front pueda pintar siempre todas las claves.
  it("agrupa incidencias, reservas y miembros por estado/rol con ceros por defecto", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 1, id_community: 1, role: "PRESIDENT" });
    mocks.repo.countIssuesByStatus.mockResolvedValue([
      { status: "PENDING", total: 4 },
      { status: "REJECTED", total: 1 },
    ]);
    mocks.repo.countBookingsByStatus.mockResolvedValue([{ status: "CONFIRMED", total: 6 }]);
    mocks.repo.countActiveMembersByRole.mockResolvedValue([{ role: "NEIGHBOR", total: 8 }]);

    const { controller, req, res, next } = createHarness();
    await controller.getSummary(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const { summary } = res.json.mock.calls[0][0].data;
    expect(summary.role).toBe("PRESIDENT");
    expect(summary.kpis.open_issues).toBe(4); // solo PENDING e IN_PROGRESS (REJECTED no cuenta)
    expect(summary.kpis.pending_bookings).toBe(0); // sin filas PENDING
    expect(summary.kpis.issues_by_status).toEqual({
      PENDING: 4,
      IN_PROGRESS: 0,
      RESOLVED: 0,
      REJECTED: 1,
    });
    expect(summary.kpis.bookings_by_status).toEqual({
      PENDING: 0,
      CONFIRMED: 6,
      CANCELLED: 0,
      REJECTED: 0,
    });
    expect(summary.kpis.active_members).toEqual({
      total: 8,
      by_role: { NEIGHBOR: 8, PRESIDENT: 0 },
    });
    expect(mocks.repo.countIssuesByStatusForUser).not.toHaveBeenCalled();
  });

  // Formato de salida de las listas del panel: fechas recortadas a
  // `YYYY-MM-DD` y límite 5 para no saturar el resumen.
  it("lista reuniones próximas y votos abiertos con formato de salida", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 1, id_community: 1, role: "PRESIDENT" });
    mocks.repo.listUpcomingMeetings.mockResolvedValue([
      {
        id_meeting: 4,
        date: "2026-12-10 00:00:00",
        start_time: "18:00:00",
        end_time: "19:30:00",
        title: "Junta",
        state: "SCHEDULED",
      },
    ]);
    mocks.repo.listOpenVotes.mockResolvedValue([
      { id_vote: 9, id_meeting: 4, title: "Parque", opens_at: null, closes_at: null },
    ]);
    const service = new DashboardService();

    const summary = await service.getSummary(1, NOW);

    expect(summary.kpis.upcoming_meetings).toEqual([
      {
        id_meeting: 4,
        date: "2026-12-10",
        start_time: "18:00:00",
        end_time: "19:30:00",
        title: "Junta",
        state: "SCHEDULED",
      },
    ]);
    expect(summary.kpis.open_votes).toEqual([
      { id_vote: 9, id_meeting: 4, title: "Parque", opens_at: null, closes_at: null },
    ]);
    expect(mocks.repo.listUpcomingMeetings).toHaveBeenCalledWith(1, {
      fromDate: "2026-12-03",
      limit: 5,
    });
    expect(mocks.repo.listOpenVotes).toHaveBeenCalledWith(1, { now: NOW, limit: 5 });
  });
});

// Fallos tempranos: sin comunidad o reloj válidos no debe
// consultarse la base de datos.
describe("dashboard — errores de acceso y de reloj", () => {
  // Sin comunidad → 403 propagado con `next(error)` y ninguna
  // consulta al repositorio.
  it("rechaza con 403 si el usuario no pertenece a ninguna comunidad", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 7, id_community: null, role: "NEIGHBOR" });
    const { controller, req, res, next } = createHarness();

    await controller.getSummary(req, res, next);

    const error = next.mock.calls[0][0];
    expect(error.statusCode).toBe(403);
    expect(error.code).toBe("FORBIDDEN");
    expect(res.status).not.toHaveBeenCalled();
    expect(mocks.repo.countIssuesByStatusForUser).not.toHaveBeenCalled();
  });

  // `id_community` no numérico (p. ej. "abc") → 403 antes de
  // montar cualquier query.
  it("rechaza con 403 si la comunidad no es un identificador numérico válido", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 7, id_community: "abc", role: "NEIGHBOR" });
    const service = new DashboardService();

    await expect(service.getSummary(7)).rejects.toMatchObject({
      statusCode: 403,
      code: "FORBIDDEN",
    });
  });

  // `now` estricto: cualquier otro formato → 400 con el campo y el
  // valor recibidos para poder depurar en el cliente.
  it("valida la marca `now` con formato YYYY-MM-DD HH:mm:ss", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 1, id_community: 1, role: "PRESIDENT" });
    const service = new DashboardService();

    await expect(service.getSummary(1, "03-12-2026 10:00")).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      details: { field: "now", received: "03-12-2026 10:00" },
    });
    // `now` no string también cae en la validación.
    await expect(service.getSummary(1, 1712345678)).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  // Un fallo del repositorio no se convierte en 200: llega a
  // `next` conservando su código (UNAUTHORIZED).
  it("propaga el error del repositorio al cliente vía next(error)", async () => {
    mocks.membership.loadMember.mockRejectedValue(
      Object.assign(new Error("cuenta caída"), { statusCode: 401, code: "UNAUTHORIZED" }),
    );
    const { controller, req, res, next } = createHarness();

    await controller.getSummary(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "UNAUTHORIZED" }));
    expect(res.status).not.toHaveBeenCalled();
  });

  // Sin `now` se usa la hora UTC actual y `fromDate` se deriva de
  // esa misma marca: ambas vistas ven el mismo «hoy».
  it("sin `now` usa la hora UTC actual como reloj del panel", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 7, id_community: 1, role: "NEIGHBOR" });
    const service = new DashboardService();

    const summary = await service.getSummary(7);

    expect(summary.generated_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    const options = mocks.repo.listUpcomingMeetings.mock.calls[0][1];
    expect(options.fromDate).toBe(summary.generated_at.slice(0, 10));
    expect(options.limit).toBe(1);
  });
});
