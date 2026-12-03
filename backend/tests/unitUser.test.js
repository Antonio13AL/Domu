// =============================================================
// Tests unitarios de usuarios: `userController` → `userService`
// con `UserRepository` y `MembershipService` simulados (sin MySQL).
// =============================================================
//
// Nivel: unitario — listado con filtros y paginación, detalle con
// pertenencia a comunidad, alta administrativa (hash real de
// contraseña), edición con detección de duplicados y cambio de
// estado. Los repositorios devuelven fixtures o rechazan con los
// `errno` de MySQL para ejercitar los `catch` del servicio.
// =============================================================

import { beforeEach, describe, expect, it, vi } from "vitest";

// `vi.hoisted` se ejecuta antes que las fábricas de `vi.mock`
// (que Vitest eleva al inicio del fichero): sin este orden, esas
// fábricas no podrían referenciar `mocks` al evaluarse.
const mocks = vi.hoisted(() => ({
  repo: {
    countAll: vi.fn(),
    findAll: vi.fn(),
    findById: vi.fn(),
    findByEmail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateStatus: vi.fn(),
  },
  membership: {
    loadMember: vi.fn(),
  },
}));

// Sustituye el repositorio real: la clase simulada devuelve en su
// constructor el objeto compartido `mocks.repo`, así cada test
// decide qué «devuelve la BD» sin conexión a MySQL.
vi.mock("../src/repositories/userRepository.js", () => ({
  UserRepository: class {
    constructor() {
      return mocks.repo;
    }
  },
}));

// Ídem con MembershipService: los tests simulan la pertenencia a
// comunidad (o su ausencia) sin consultar la tabla memberships.
vi.mock("../src/services/membershipService.js", () => ({
  MembershipService: class {
    constructor() {
      return mocks.membership;
    }
  },
}));

// Import dinámico posterior a los `vi.mock`: el controlador nace
// ya inyectado con los repositorios y servicios simulados.
const { UserController } = await import("../src/controllers/userController.js");

// Fila de usuario devuelta por defecto por el repositorio;
// `password_hash` es un valor bcrypt falso para poder comprobar
// que jamás se devuelve en las respuestas.
const ROW = {
  id_user: 7,
  name: "Ana",
  surname: "García",
  email: "ana.garcia@domu.es",
  phone: "600123456",
  role: "NEIGHBOR",
  id_community: 1,
  housing: "3ºB",
  password_hash: "$2a$12$secreto",
  is_active: 1,
  created_at: "2026-11-08 10:00:00",
};

// Payload de alta con espacios de sobra y correo en caja mixta:
// prepara los casos de normalización (trim + minúsculas) del servicio.
const ALTA = {
  name: " Luis ",
  surname: "Torres Ruiz",
  email: "  Luis.Torres@Domu.es ",
  password: "Vecino1234!",
  role: "NEIGHBOR",
  id_community: 1,
  housing: "1ºA",
  phone: "600654321",
};

// Restaura el estado por defecto de cada mock entre tests: sin esto,
// los `Once` y las llamadas contadas de un caso anterior
// contaminarían al siguiente.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.countAll.mockResolvedValue(0);
  mocks.repo.findAll.mockResolvedValue([]);
  mocks.repo.findById.mockResolvedValue(ROW);
  mocks.repo.findByEmail.mockResolvedValue(null);
  mocks.repo.create.mockResolvedValue(9);
  mocks.repo.update.mockResolvedValue(1);
  mocks.repo.updateStatus.mockResolvedValue(1);
  mocks.membership.loadMember.mockResolvedValue({
    id: 1,
    id_community: 1,
    role: "PRESIDENT",
    is_active: 1,
  });
});

// `res` simulado en cadena (`status` devuelve `res`) para capturar
// a la vez el código de estado y el payload de `json`.
function createRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

// Monta req/res/next para invocar el controlador a mano; por
// defecto el actor autenticado es presidente de la comunidad 1.
function createHarness({ params = {}, query = {}, body = {}, user } = {}) {
  const controller = new UserController();
  const req = {
    params,
    query,
    body,
    user: user ?? { id: 1, role: "PRESIDENT" },
  };
  const res = createRes();
  const next = vi.fn();
  return { controller, req, res, next };
}

// Área: listado paginado con filtros, siempre acotado a la
// comunidad del solicitante.
describe("user — listado", () => {
  // Escenario feliz del listado: los filtros deben llegar
  // normalizados al repositorio y la paginación se calcula con el
  // total devuelto por `countAll`.
  it("lista con filtros de rol y estado y devuelve la paginación", async () => {
    mocks.repo.countAll.mockResolvedValue(1);
    mocks.repo.findAll.mockResolvedValue([ROW]);

    const { controller, req, res, next } = createHarness({
      query: { role: "NEIGHBOR", is_active: "true", sort: "name", order: "asc", limit: "5" },
    });
    await controller.list(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    const data = res.json.mock.calls[0][0].data;
    expect(data.users).toHaveLength(1);
    // El hash de contraseña no puede viajar al cliente ni en el listado.
    expect(data.users[0]).not.toHaveProperty("password_hash");
    // `limit` llega como string del query y vuelve como número;
    // `total_pages` se deriva de total/limit.
    expect(data).toMatchObject({ page: 1, limit: 5, total: 1, total_pages: 1 });
    // El repositorio recibe claves camelCase ya convertidas: el
    // booleano `is_active` del query y la comunidad tomada de la
    // membresía, nunca del parámetro del cliente.
    expect(mocks.repo.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        role: "NEIGHBOR",
        isActive: true,
        idCommunity: 1,
        sort: "name",
        order: "asc",
      }),
    );
  });

  // Cada filtro inválido se rechaza antes de tocar la BD; pedir la
  // comunidad de otro responde 403 para no sondear usuarios ajenos.
  it("rechaza con 400 los filtros de rol, estado y comunidad inválidos", async () => {
    // Rol fuera de la lista blanca.
    const a = createHarness({ query: { role: "ADMIN" } });
    await a.controller.list(a.req, a.res, a.next);
    expect(a.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      details: { field: "role" },
    });

    // is_active que no es booleano.
    const b = createHarness({ query: { is_active: "quizas" } });
    await b.controller.list(b.req, b.res, b.next);
    expect(b.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      details: { field: "is_active", received: "quizas" },
    });

    // id_community no numérica y ajena a la del solicitante.
    const c = createHarness({ query: { id_community: "abc" } });
    await c.controller.list(c.req, c.res, c.next);
    expect(c.next.mock.calls[0][0].message).toContain("id_community debe ser un número positivo");

    // El actor es de la comunidad 1: pedir la 2 es una fuga entre
    // comunidades, por eso 403 y no 400.
    const d = createHarness({ query: { id_community: "2" } });
    await d.controller.list(d.req, d.res, d.next);
    expect(d.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });
    expect(mocks.repo.findAll).not.toHaveBeenCalled();
  });

  // Sin membresía el servicio devuelve vacío SIN llamar a findAll:
  // así nunca se cae al listado completo de todas las comunidades.
  it("devuelve listado vacío si el solicitante no pertenece a ninguna comunidad", async () => {
    mocks.membership.loadMember.mockResolvedValue({ id: 1, id_community: null, role: "NEIGHBOR" });
    const { controller, req, res, next } = createHarness({ query: {} });

    await controller.list(req, res, next);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data).toMatchObject({
      users: [],
      total: 0,
      total_pages: 0,
    });
    expect(mocks.repo.findAll).not.toHaveBeenCalled();
  });
});

// Área: autorización de lectura individual con sus cuatro códigos.
describe("user — detalle", () => {
  // En un solo caso se recorren las cuatro ramas del endpoint:
  // acceso propio, recurso inexistente, recurso de otra comunidad
  // e id mal formado.
  it("devuelve 200 en comunidad propia, 404, 403 ajeno y 400 con id inválido", async () => {
    const ok = createHarness({ params: { userId: "7" } });
    await ok.controller.getById(ok.req, ok.res, ok.next);
    expect(ok.res.status).toHaveBeenCalledWith(200);
    // El detalle tampoco expone el hash de contraseña.
    expect(ok.res.json.mock.calls[0][0].data.user).not.toHaveProperty("password_hash");

    mocks.repo.findById.mockResolvedValue(null);
    // Rama 404: el repositorio no devuelve la fila.
    const noExiste = createHarness({ params: { userId: "404" } });
    await noExiste.controller.getById(noExiste.req, noExiste.res, noExiste.next);
    expect(noExiste.next.mock.calls[0][0]).toMatchObject({
      statusCode: 404,
      message: "El usuario solicitado no existe.",
    });

    // Rama 403: la fila existe pero es de otra comunidad; el
    // mensaje no debe revelar sus datos.
    mocks.repo.findById.mockResolvedValue({ ...ROW, id_community: 2 });
    const ajeno = createHarness({ params: { userId: "7" } });
    await ajeno.controller.getById(ajeno.req, ajeno.res, ajeno.next);
    expect(ajeno.next.mock.calls[0][0]).toMatchObject({
      statusCode: 403,
      message: "No pertenece a esta comunidad.",
    });

    // Rama 400: `details` identifica el parámetro (field/received).
    const malId = createHarness({ params: { userId: "abc" } });
    await malId.controller.getById(malId.req, malId.res, malId.next);
    expect(malId.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      details: { field: "userId", received: "abc" },
    });
  });
});

// Área: alta administrativa — normalización, hash de contraseña
// y mapeo de permisos, validación y duplicados a sus códigos.
describe("user — alta administrativa", () => {
  // Alta válida: el repositorio debe recibir el correo en
  // minúsculas, el nombre recortado y la comunidad del presidente.
  it("crea el usuario normalizando correo y huecos, y responde 201", async () => {
    // Tras crear (id 9) el servicio relee la fila para responder:
    // este `Once` simula esa segunda lectura.
    mocks.repo.findById.mockResolvedValueOnce({ ...ROW, id_user: 9 });
    const { controller, req, res, next } = createHarness({ body: ALTA });

    await controller.create(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    // Normalización visible en lo que llega al repositorio: correo en
    // minúsculas, nombre sin espacios y comunidad fijada por el
    // servidor (la del solicitante), no por el body.
    expect(mocks.repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "luis.torres@domu.es",
        name: "Luis",
        idCommunity: 1,
        role: "NEIGHBOR",
        housing: "1ºA",
        phone: "600654321",
      }),
    );
    // La contraseña se guarda hasheada, nunca en claro.
    const args = mocks.repo.create.mock.calls[0][0];
    // Prefijo bcrypt ($2a$/$2b$/$2y$): si el servicio guardara la
    // contraseña en claro, esta comprobación fallaría.
    expect(args.password).toMatch(/^\$2[aby]\$/);
    expect(args.password).not.toBe(ALTA.password);
  });

  // Matriz de rechazos del alta: permisos (403), validación (400),
  // duplicado previo y por BD (409) y FK inexistente (400); un
  // error desconocido no debe disfrazarse de conflicto.
  it("bloquea el alta sin comunidad, con datos inválidos o con correo duplicado", async () => {
    // 403: solicitante sin comunidad.
    mocks.membership.loadMember.mockResolvedValue({ id: 1, id_community: null });
    const sinComunidad = createHarness({ body: ALTA });
    await sinComunidad.controller.create(sinComunidad.req, sinComunidad.res, sinComunidad.next);
    expect(sinComunidad.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    // 400: validación del modelo (correo y contraseña mal formados).
    mocks.membership.loadMember.mockResolvedValue({ id: 1, id_community: 1 });
    const invalido = createHarness({ body: { ...ALTA, email: "no-correo", password: "1" } });
    await invalido.controller.create(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      message: "Los datos del usuario no son válidos.",
    });

    // 403: id_community distinta de la del solicitante.
    const otraComunidad = createHarness({ body: { ...ALTA, id_community: 2 } });
    await otraComunidad.controller.create(
      otraComunidad.req,
      otraComunidad.res,
      otraComunidad.next,
    );
    expect(otraComunidad.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    // 409: el correo ya existe (comprobación previa).
    mocks.repo.findByEmail.mockResolvedValue(ROW);
    const duplicado = createHarness({ body: ALTA });
    await duplicado.controller.create(duplicado.req, duplicado.res, duplicado.next);
    expect(duplicado.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    // 409: duplicado detectado por la BD (errno 1062) y 400 por FK (1452).
    mocks.repo.findByEmail.mockResolvedValue(null);
    mocks.repo.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { errno: 1062 }));
    const dupBd = createHarness({ body: ALTA });
    await dupBd.controller.create(dupBd.req, dupBd.res, dupBd.next);
    expect(dupBd.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    mocks.repo.create.mockRejectedValueOnce(Object.assign(new Error("fk"), { errno: 1452 }));
    const fk = createHarness({ body: ALTA });
    await fk.controller.create(fk.req, fk.res, fk.next);
    expect(fk.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      message: "La comunidad indicada no existe.",
    });

    // Error desconocido: se propaga tal cual al manejador global.
    mocks.repo.create.mockRejectedValueOnce(new Error("fallo grave"));
    const grave = createHarness({ body: ALTA });
    await grave.controller.create(grave.req, grave.res, grave.next);
    expect(grave.next.mock.calls[0][0]).toMatchObject({ message: "fallo grave" });
    expect(grave.next.mock.calls[0][0].code).toBeUndefined();
  });
});

// Área: edición parcial con normalización, prohibición de mover
// de comunidad y duplicados.
describe("user — edición", () => {
  // Edición válida: verifica el payload EXACTO que llega al
  // repositorio, incluida la ausencia de `id_community`.
  it("edita normalizando campos y elimina id_community si coincide con la propia", async () => {
    // Dos lecturas en cadena: primero el usuario actual (permisos y
    // duplicados) y después la fila ya grabada, que es la que se
    // devuelve en la respuesta 200.
    mocks.repo.findById.mockResolvedValueOnce(ROW).mockResolvedValueOnce({
      ...ROW,
      name: "Luis",
      email: "luis.torres@domu.es",
      phone: null,
      housing: null,
    });
    const { controller, req, res, next } = createHarness({
      params: { userId: "7" },
      body: {
        name: "  Luis  ",
        surname: "Torres Ruiz",
        email: "LUIS.TORRES@domu.es",
        phone: "", // hueco → null en el servicio
        housing: "",
        id_community: 1, // la propia: se elimina de los campos a grabar
      },
    });

    await controller.update(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    // Payload exacto: solo campos con cambios y ya normalizados
    // (sin espacios, correo en minúsculas, vacíos → null).
    expect(mocks.repo.update).toHaveBeenCalledWith(7, {
      name: "Luis",
      surname: "Torres Ruiz",
      email: "luis.torres@domu.es",
      phone: null,
      housing: null,
      // `id_community` no debe viajar: quién decide la comunidad es el servidor.
    });
    // Aunque el body traiga la comunidad propia, no debe viajar al
    // repositorio: quién decide la comunidad es el servidor.
    expect(mocks.repo.update.mock.calls[0][1]).not.toHaveProperty("id_community");
  });

  // Matriz de rechazos de la edición: validación (400),
  // inexistente (404), ajeno (403), cambio de comunidad (403) y
  // duplicados previo/BD (409).
  it("bloquea la edición con validación, permisos, duplicados y errores de BD", async () => {
    // 400: validación del modelo.
    const invalido = createHarness({ params: { userId: "7" }, body: { email: "no" } });
    await invalido.controller.update(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // 404: usuario inexistente.
    mocks.repo.findById.mockResolvedValue(null);
    const noExiste = createHarness({ params: { userId: "404" }, body: { name: "Ana" } });
    await noExiste.controller.update(noExiste.req, noExiste.res, noExiste.next);
    expect(noExiste.next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });

    // 403: objetivo en otra comunidad.
    mocks.repo.findById.mockResolvedValue({ ...ROW, id_community: 2 });
    const ajeno = createHarness({ params: { userId: "7" }, body: { name: "Ana" } });
    await ajeno.controller.update(ajeno.req, ajeno.res, ajeno.next);
    expect(ajeno.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    // 403: intentar mover la cuenta a otra comunidad.
    mocks.repo.findById.mockResolvedValue(ROW);
    const mover = createHarness({ params: { userId: "7" }, body: { id_community: 2 } });
    await mover.controller.update(mover.req, mover.res, mover.next);
    expect(mover.next.mock.calls[0][0]).toMatchObject({
      statusCode: 403,
      message: "No puede cambiarse la comunidad de una cuenta desde aquí.",
    });

    // 409: correo ya usado por otra cuenta y por la propia en la BD.
    const dupPrevia = createHarness({
      params: { userId: "7" },
      body: { name: "Ana", email: "otro@domu.es" },
    });
    // El correo devuelto pertenece a OTRO usuario (id 8): con el
    // propio id el servicio lo aceptaría como mismo usuario.
    mocks.repo.findByEmail.mockResolvedValueOnce({ ...ROW, id_user: 8 });
    await dupPrevia.controller.update(dupPrevia.req, dupPrevia.res, dupPrevia.next);
    expect(dupPrevia.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    mocks.repo.findByEmail.mockResolvedValue(null);
    mocks.repo.update.mockRejectedValueOnce(Object.assign(new Error("dup"), { errno: 1062 }));
    const dupBd = createHarness({ params: { userId: "7" }, body: { email: "otro@domu.es" } });
    await dupBd.controller.update(dupBd.req, dupBd.res, dupBd.next);
    expect(dupBd.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    mocks.repo.update.mockRejectedValueOnce(Object.assign(new Error("fk"), { errno: 1452 }));
    const fk = createHarness({ params: { userId: "7" }, body: { email: "otro@domu.es" } });
    await fk.controller.update(fk.req, fk.res, fk.next);
    expect(fk.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
  });
});

// Área: activación/desactivación de cuentas con protección
// frente a la autodesactivación.
describe("user — estado de la cuenta", () => {
  // Matriz del cambio de estado: activación válida (200),
  // autodesactivación bloqueada (409) y errores de validación,
  // existencia y pertenencia.
  it("activa y desactiva con permisos, y protege la autodesactivación", async () => {
    // Activación de otra cuenta → 200.
    // Dos lecturas: la fila actual antes de decidir y la fila ya
    // actualizada tras `updateStatus` para la respuesta.
    mocks.repo.findById.mockResolvedValueOnce(ROW).mockResolvedValueOnce({
      ...ROW,
      is_active: 1,
    });
    const activar = createHarness({ params: { userId: "7" }, body: { is_active: true } });
    await activar.controller.changeStatus(activar.req, activar.res, activar.next);
    expect(activar.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.updateStatus).toHaveBeenCalledWith(7, true);

    // Autodesactivación → 409.
    // Sin esta barrera, un presidente podría desactivarse y quedar
    // fuera de su propia comunidad.
    const auto = createHarness({
      params: { userId: "1" },
      body: { is_active: false },
      user: { id: 1, role: "PRESIDENT" },
    });
    await auto.controller.changeStatus(auto.req, auto.res, auto.next);
    expect(auto.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "No puedes desactivar tu propia cuenta.",
    });

    // 400: is_active no booleano.
    const invalido = createHarness({ params: { userId: "7" }, body: { is_active: "true" } });
    await invalido.controller.changeStatus(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // 404: usuario inexistente.
    mocks.repo.findById.mockResolvedValue(null);
    const noExiste = createHarness({ params: { userId: "404" }, body: { is_active: false } });
    await noExiste.controller.changeStatus(noExiste.req, noExiste.res, noExiste.next);
    expect(noExiste.next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });

    // 403: objetivo en otra comunidad.
    mocks.repo.findById.mockResolvedValue({ ...ROW, id_community: 2 });
    const ajeno = createHarness({ params: { userId: "7" }, body: { is_active: false } });
    await ajeno.controller.changeStatus(ajeno.req, ajeno.res, ajeno.next);
    expect(ajeno.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });
  });
});
