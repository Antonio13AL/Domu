// =============================================================
// Tests unitarios de comunidades: `communityController` →
// `communityService` con `CommunityRepository` simulado (sin MySQL).
// =============================================================
//
// Nivel: unitario — alta con código de invitación generado o
// proporcionado, edición, rotación de invitación, estados,
// miembros (alta, edición de vivienda y desvinculación) y los
// permisos de lectura por pertenencia a comunidad.
// =============================================================

import { beforeEach, describe, expect, it, vi } from "vitest";

// `vi.hoisted` se ejecuta antes que las fábricas de `vi.mock`
// (que Vitest eleva al inicio del fichero): sin este orden, esas
// fábricas no podrían referenciar `mocks` al evaluarse.
const mocks = vi.hoisted(() => ({
  repo: {
    findUserCommunityId: vi.fn(),
    findById: vi.fn(),
    findByInviteCode: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateStatus: vi.fn(),
    updateInviteCode: vi.fn(),
    countAll: vi.fn(),
    findAll: vi.fn(),
    countMembers: vi.fn(),
    findMembers: vi.fn(),
    findUserById: vi.fn(),
    linkMember: vi.fn(),
    findMemberById: vi.fn(),
    updateMemberHousing: vi.fn(),
    unlinkMember: vi.fn(),
  },
}));

// Sustituye el repositorio real: la clase simulada devuelve en su
// constructor el objeto compartido `mocks.repo`, así el servicio
// usa funciones espía en lugar de tocar MySQL.
vi.mock("../src/repositories/communityRepository.js", () => ({
  CommunityRepository: class {
    constructor() {
      return mocks.repo;
    }
  },
}));

// Import dinámico tras el `vi.mock`: el controlador nace ya
// inyectado con el repositorio simulado.
const { CommunityController } = await import("../src/controllers/communityController.js");

// Fila de comunidad por defecto, con `invite_code` ya asignado:
// sirve tanto para lecturas como para detectar duplicados.
const COMUNIDAD = {
  id_community: 1,
  name: "Residencial Almendros",
  address: "Calle Olmo 12",
  city: "Madrid",
  postal_code: "28013",
  invite_code: "AB12CD34",
  is_active: 1,
  created_at: "2026-11-11 10:00:00",
  updated_at: "2026-11-11 10:00:00",
};

// Usuario SIN comunidad (`id_community: null`): sirve de alta de
// miembro y de fila devuelta tras desvincular.
const USUARIO = {
  id_user: 9,
  name: "Luis",
  surname: "Torres",
  email: "luis@domu.es",
  phone: null,
  role: "NEIGHBOR",
  id_community: null,
  housing: null,
  password_hash: "$2a$12$x",
  is_active: 1,
  created_at: "2026-11-08 10:00:00",
};

// Payload mínimo de alta (los campos obligatorios del modelo).
const ALTA = {
  name: "Residencial Almendros",
  address: "Calle Olmo 12",
  city: "Madrid",
  postal_code: "28013",
};

// Actores del harness: el presidente NO pasa por la comprobación
// de membresía; el vecino siempre está acotado a la comunidad 1.
const PRESIDENTE = { id: 1, role: "PRESIDENT", id_community: 1 };
const VECINO = { id: 7, role: "NEIGHBOR", id_community: 1 };

// Restaura el estado por defecto de cada mock entre tests para
// que los `Once` y los contadores de un caso anterior no
// contaminen al siguiente.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.findUserCommunityId.mockResolvedValue({ id_community: 1 });
  mocks.repo.findById.mockResolvedValue(COMUNIDAD);
  mocks.repo.findByInviteCode.mockResolvedValue(null);
  mocks.repo.create.mockResolvedValue(1);
  mocks.repo.update.mockResolvedValue(1);
  mocks.repo.updateStatus.mockResolvedValue(1);
  mocks.repo.updateInviteCode.mockResolvedValue(1);
  mocks.repo.countAll.mockResolvedValue(0);
  mocks.repo.findAll.mockResolvedValue([]);
  mocks.repo.countMembers.mockResolvedValue(0);
  mocks.repo.findMembers.mockResolvedValue([]);
  mocks.repo.findUserById.mockResolvedValue(null);
  mocks.repo.findMemberById.mockResolvedValue(null);
});

// `res` simulado en cadena (`status` devuelve `res`) para capturar
// el código de estado y el payload de `json`.
function createRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

// Monta req/res/next para invocar el controlador a mano; por
// defecto el actor es el presidente de la comunidad 1.
function createHarness({ params = {}, query = {}, body = {}, user } = {}) {
  const controller = new CommunityController();
  const req = { params, query, body, user: user ?? PRESIDENTE };
  const res = createRes();
  const next = vi.fn();
  return { controller, req, res, next };
}

// Área: listado acotado por rol y detalle con autorización de
// pertenencia.
describe("community — listado y detalle", () => {
  // El presidente ve todas las comunidades: la paginación se
  // calcula con el total real y el `offset` viaja al repositorio.
  it("lista como presidente con filtros de estado y paginación", async () => {
    mocks.repo.countAll.mockResolvedValue(1);
    mocks.repo.findAll.mockResolvedValue([COMUNIDAD]);
    const { controller, req, res, next } = createHarness({
      query: { is_active: "true", sort: "name", order: "asc", page: "2", limit: "10" },
    });

    await controller.list(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    const data = res.json.mock.calls[0][0].data;
    expect(data.communities).toHaveLength(1);
    // Los valores de paginación llegan del query como string:
    // aquí deben haberse convertido a número.
    expect(data).toMatchObject({ page: 2, limit: 10, total: 1, total_pages: 1 });
    expect(data.communities[0].is_active).toBe(true);
    expect(mocks.repo.findAll).toHaveBeenCalledWith(
      // Página 2 con limit 10 → offset 10: la segunda página empieza
      // en el registro 10, no en el 0.
      expect.objectContaining({ isActive: true, sort: "name", order: "asc", offset: 10 }),
    );
    // El presidente no necesita comprobación de membresía.
    expect(mocks.repo.findUserCommunityId).not.toHaveBeenCalled();
  });

  // El filtro de comunidad lo inyecta el servidor (membresía),
  // nunca el cliente; sin membresía se responde vacío sin
  // consultar la tabla de comunidades.
  it("acota al vecino su comunidad y devuelve vacío si no tiene membresía", async () => {
    mocks.repo.countAll.mockResolvedValue(1);
    mocks.repo.findAll.mockResolvedValue([COMUNIDAD]);
    const vecino = createHarness({ user: VECINO });
    await vecino.controller.list(vecino.req, vecino.res, vecino.next);
    expect(mocks.repo.findAll).toHaveBeenCalledWith(
      // El vecino solo recibe filas de SU comunidad.
      expect.objectContaining({ idCommunity: 1 }),
    );

    // Sin membresía → listado vacío sin consultar la tabla de comunidades.
    mocks.repo.findUserCommunityId.mockResolvedValue(null);
    const sinComunidad = createHarness({ user: VECINO });
    await sinComunidad.controller.list(sinComunidad.req, sinComunidad.res, sinComunidad.next);
    expect(sinComunidad.res.json.mock.calls[0][0].data).toMatchObject({
      communities: [],
      total: 0,
    });
    // Solo se contó una vez (en el primer listado): el segundo
    // listado, sin membresía, se corta antes de `countAll`.
    expect(mocks.repo.countAll).toHaveBeenCalledTimes(1);

    // Filtro is_active inválido → 400.
    const invalido = createHarness({ query: { is_active: "quizas" } });
    await invalido.controller.list(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      details: { field: "is_active" },
    });
  });

  // Cuatro ramas del detalle: miembro, fila inexistente,
  // comunidad ajena e id no numérico.
  it("devuelve 200 al miembro, 404 inexistente, 403 ajeno y 400 con id inválido", async () => {
    const ok = createHarness({ params: { communityId: "1" }, user: VECINO });
    await ok.controller.getById(ok.req, ok.res, ok.next);
    expect(ok.res.status).toHaveBeenCalledWith(200);

    mocks.repo.findById.mockResolvedValue(null);
    const noExiste = createHarness({ params: { communityId: "404" } });
    await noExiste.controller.getById(noExiste.req, noExiste.res, noExiste.next);
    expect(noExiste.next.mock.calls[0][0]).toMatchObject({
      statusCode: 404,
      message: "La comunidad solicitada no existe.",
    });

    mocks.repo.findById.mockResolvedValue(COMUNIDAD);
    mocks.repo.findUserCommunityId.mockResolvedValue({ id_community: 2 });
    const ajeno = createHarness({ params: { communityId: "1" } });
    await ajeno.controller.getById(ajeno.req, ajeno.res, ajeno.next);
    expect(ajeno.next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });

    const malId = createHarness({ params: { communityId: "abc" } });
    await malId.controller.getById(malId.req, malId.res, malId.next);
    expect(malId.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      details: { field: "communityId", received: "abc" },
    });
  });
});

// Área: alta de comunidad con código de invitación propio o
// generado y sus duplicados.
describe("community — alta", () => {
  // Código del body: se normaliza a mayúsculas y sin espacios
  // antes de comprobar unicidad y guardarlo.
  it("crea con el código proporcionado y responde 201", async () => {
    const { controller, req, res, next } = createHarness({
      body: { ...ALTA, invite_code: " Nuevo1234 " },
    });
    await controller.create(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    // La unicidad se comprueba sobre el código ya normalizado.
    expect(mocks.repo.findByInviteCode).toHaveBeenCalledWith("NUEVO1234");
    expect(mocks.repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ inviteCode: "NUEVO1234", postalCode: "28013" }),
    );
    expect(res.json.mock.calls[0][0].data.community).toMatchObject({ id_community: 1 });
  });

  // Sin código el servicio genera uno único (5 intentos como
  // máximo); si siempre colisiona o el body ya trae otro en uso,
  // responde 409.
  it("genera el código cuando no llega y agota intentos con 409", async () => {
    // Sin código → se genera uno único (findByInviteCode → null).
    const { controller, req, res, next } = createHarness({ body: ALTA });
    await controller.create(req, res, next);
    expect(next).not.toHaveBeenCalled();
    const { inviteCode } = mocks.repo.create.mock.calls[0][0];
    // Alfabeto de 8 caracteres sin I/O ni 0/1: evita códigos
    // ambiguos cuando se teclean o se leen.
    expect(inviteCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);

    // 400: validación del modelo.
    const invalido = createHarness({ body: { name: "X" } });
    await invalido.controller.create(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({
      statusCode: 400,
      message: "Los datos de la comunidad no son válidos.",
    });

    // 409: el código indicado ya está en uso (comprobación previa).
    mocks.repo.findByInviteCode.mockResolvedValue(COMUNIDAD);
    const enUso = createHarness({ body: { ...ALTA, invite_code: "AB12CD34" } });
    await enUso.controller.create(enUso.req, enUso.res, enUso.next);
    expect(enUso.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "El código de invitación ya está en uso.",
    });

    // 409: la generación automática agota los 5 intentos.
    // El mock sigue devolviendo comunidad para cualquier código:
    // los 5 intentos colisionan y toca el 409 de agotamiento.
    const generador = createHarness({ body: ALTA });
    await generador.controller.create(generador.req, generador.res, generador.next);
    expect(generador.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("código de invitación único"),
    });

    // 409: duplicado detectado por la BD (errno 1062).
    mocks.repo.findByInviteCode.mockResolvedValue(null);
    mocks.repo.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { errno: 1062 }));
    const dupBd = createHarness({ body: ALTA });
    await dupBd.controller.create(dupBd.req, dupBd.res, dupBd.next);
    expect(dupBd.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });
  });
});

// Área: edición parcial, cambio de estado y rotación del código
// de invitación.
describe("community — edición, estado e invitación", () => {
  // Normalización de la edición y booleano estricto en el estado:
  // el string "true" no debe aceptarse como booleano.
  it("edita con recorte de espacios, cambia el estado y valida sus entradas", async () => {
    // Edición → 200 con campos normalizados.
    const editar = createHarness({
      params: { communityId: "1" },
      body: { name: "  Almendros  ", city: " Madrid " },
    });
    await editar.controller.update(editar.req, editar.res, editar.next);
    expect(editar.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.update).toHaveBeenCalledWith(1, { name: "Almendros", city: "Madrid" });

    // 400: validación de la edición.
    const invalido = createHarness({ params: { communityId: "1" }, body: {} });
    await invalido.controller.update(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // Estado → 200 con booleano estricto; 400 si no lo es.
    const estado = createHarness({
      params: { communityId: "1" },
      body: { is_active: false },
    });
    await estado.controller.changeStatus(estado.req, estado.res, estado.next);
    expect(estado.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.updateStatus).toHaveBeenCalledWith(1, false);

    const estadoInvalido = createHarness({
      params: { communityId: "1" },
      body: { is_active: "true" },
    });
    await estadoInvalido.controller.changeStatus(
      estadoInvalido.req,
      estadoInvalido.res,
      estadoInvalido.next,
    );
    expect(estadoInvalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
  });

  // Rotación del código: con valor propio, generado al azar o
  // rechazado por duplicado/formato inválido.
  it("rota el código de invitación con código propio o generado, y detecta duplicados", async () => {
    // Con código nuevo → mayúsculas y 200.
    const conCodigo = createHarness({
      params: { communityId: "1" },
      body: { invite_code: "Nuevo1234" },
    });
    await conCodigo.controller.rotateInviteCode(conCodigo.req, conCodigo.res, conCodigo.next);
    expect(conCodigo.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.updateInviteCode).toHaveBeenCalledWith(1, "NUEVO1234");

    // Sin código → se genera uno aleatorio.
    const generado = createHarness({ params: { communityId: "1" }, body: {} });
    await generado.controller.rotateInviteCode(generado.req, generado.res, generado.next);
    expect(generado.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.updateInviteCode).toHaveBeenCalledWith(
      1,
      // Mismo formato que en el alta: la rotación generada respeta
      // el alfabeto y la longitud.
      expect.stringMatching(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/),
    );

    // 409: el código ya pertenece a otra comunidad.
    mocks.repo.findByInviteCode.mockResolvedValue({ id_community: 2 });
    const enUso = createHarness({
      params: { communityId: "1" },
      body: { invite_code: "AB12CD34" },
    });
    await enUso.controller.rotateInviteCode(enUso.req, enUso.res, enUso.next);
    expect(enUso.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    // 409 por errno 1062 en la escritura.
    mocks.repo.findByInviteCode.mockResolvedValue(null);
    mocks.repo.updateInviteCode.mockRejectedValueOnce(Object.assign(new Error("dup"), { errno: 1062 }));
    const dupBd = createHarness({
      params: { communityId: "1" },
      body: { invite_code: "OTRO1234" },
    });
    await dupBd.controller.rotateInviteCode(dupBd.req, dupBd.res, dupBd.next);
    expect(dupBd.next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });

    // 400: invitación con formato inválido.
    const invalido = createHarness({
      params: { communityId: "1" },
      body: { invite_code: "ab-" },
    });
    await invalido.controller.rotateInviteCode(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
  });
});

// Área: miembros de la comunidad — listado, alta, vivienda y
// desvinculación.
describe("community — miembros", () => {
  // El listado de miembros busca/ordena en el repositorio y
  // devuelve la proyección segura (sin `password_hash`).
  it("lista miembros con paginación y su proyección sin contraseña", async () => {
    mocks.repo.countMembers.mockResolvedValue(1);
    mocks.repo.findMembers.mockResolvedValue([USUARIO]);
    const { controller, req, res, next } = createHarness({
      params: { communityId: "1" },
      query: { search: "luis", sort: "surname" },
      user: VECINO,
    });

    await controller.listMembers(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    const data = res.json.mock.calls[0][0].data;
    // Nunca se filtra el hash de los vecinos listados.
    expect(data.members[0]).not.toHaveProperty("password_hash");
    expect(data).toMatchObject({ total: 1, total_pages: 1 });
    expect(mocks.repo.findMembers).toHaveBeenCalledWith(
      expect.objectContaining({ communityId: 1, search: "luis", sort: "surname" }),
    );
  });

  // Alta de miembros: vivienda indicada o heredada del usuario,
  // más los rechazos por inexistencia, doble pertenencia y
  // validación.
  it("vincula miembros y gestiona su vivienda, con sus 404/409", async () => {
    // Alta → 200 con la vivienda indicada.
    mocks.repo.findUserById.mockResolvedValue(USUARIO);
    mocks.repo.findMemberById.mockResolvedValue({ ...USUARIO, id_community: 1, housing: "1ºA" });
    const alta = createHarness({
      params: { communityId: "1" },
      body: { id_user: 9, housing: " 1ºA " },
    });
    await alta.controller.addMember(alta.req, alta.res, alta.next);
    expect(alta.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.linkMember).toHaveBeenCalledWith(1, 9, "1ºA");

    // Alta sin vivienda → se conserva la que traía el usuario.
    mocks.repo.findUserById.mockResolvedValue({ ...USUARIO, housing: "Ático" });
    const hereda = createHarness({ params: { communityId: "1" }, body: { id_user: 9 } });
    await hereda.controller.addMember(hereda.req, hereda.res, hereda.next);
    // Sin `housing` en el body se conserva el que ya traía el
    // usuario (no se borra la vivienda actual).
    expect(mocks.repo.linkMember).toHaveBeenLastCalledWith(1, 9, "Ático");

    // 404: usuario inexistente; 409: ya miembro o de otra comunidad.
    mocks.repo.findUserById.mockResolvedValue(null);
    const noExiste = createHarness({ params: { communityId: "1" }, body: { id_user: 404 } });
    await noExiste.controller.addMember(noExiste.req, noExiste.res, noExiste.next);
    expect(noExiste.next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });

    mocks.repo.findUserById.mockResolvedValue({ ...USUARIO, id_community: 1 });
    const yaMiembro = createHarness({ params: { communityId: "1" }, body: { id_user: 9 } });
    await yaMiembro.controller.addMember(yaMiembro.req, yaMiembro.res, yaMiembro.next);
    expect(yaMiembro.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: "El usuario ya es miembro de esta comunidad.",
    });

    mocks.repo.findUserById.mockResolvedValue({ ...USUARIO, id_community: 5 });
    const otraComunidad = createHarness({ params: { communityId: "1" }, body: { id_user: 9 } });
    await otraComunidad.controller.addMember(
      otraComunidad.req,
      otraComunidad.res,
      otraComunidad.next,
    );
    expect(otraComunidad.next.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("ya pertenece a otra comunidad"),
    });

    // 400: validación (falta id_user).
    const invalido = createHarness({ params: { communityId: "1" }, body: {} });
    await invalido.controller.addMember(invalido.req, invalido.res, invalido.next);
    expect(invalido.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
  });

  // Vivienda editable (vacío → null) y desvinculación que deja
  // la cuenta sin comunidad; los ids inexistentes responden 404.
  it("edita la vivienda del miembro y lo desvincula, con 404 si no existe", async () => {
    // Edición de vivienda → 200 (vacío o null → null).
    mocks.repo.findMemberById.mockResolvedValue({ ...USUARIO, id_community: 1 });
    const editar = createHarness({
      params: { communityId: "1", userId: "9" },
      body: { housing: "  Ático  " },
    });
    await editar.controller.updateMember(editar.req, editar.res, editar.next);
    expect(editar.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.updateMemberHousing).toHaveBeenCalledWith(1, 9, "Ático");

    const vacio = createHarness({
      params: { communityId: "1", userId: "9" },
      body: { housing: "" },
    });
    await vacio.controller.updateMember(vacio.req, vacio.res, vacio.next);
    // Un `housing` vacío se guarda como null: la vivienda se limpia
    // en la BD, no se mantiene la anterior.
    expect(mocks.repo.updateMemberHousing).toHaveBeenLastCalledWith(1, 9, null);

    // 404: el miembro no está en la comunidad.
    mocks.repo.findMemberById.mockResolvedValue(null);
    const noExiste = createHarness({
      params: { communityId: "1", userId: "404" },
      body: { housing: "X" },
    });
    await noExiste.controller.updateMember(noExiste.req, noExiste.res, noExiste.next);
    expect(noExiste.next.mock.calls[0][0]).toMatchObject({
      statusCode: 404,
      message: "El miembro solicitado no existe en esta comunidad.",
    });

    // 400: identificador de usuario inválido.
    const malId = createHarness({
      params: { communityId: "1", userId: "abc" },
      body: { housing: "X" },
    });
    await malId.controller.updateMember(malId.req, malId.res, malId.next);
    expect(malId.next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });

    // Desvinculación → 200 con el usuario ya sin comunidad.
    mocks.repo.findMemberById.mockResolvedValue({ ...USUARIO, id_community: 1 });
    mocks.repo.findUserById.mockResolvedValue({ ...USUARIO, id_community: null });
    const borrar = createHarness({ params: { communityId: "1", userId: "9" } });
    await borrar.controller.removeMember(borrar.req, borrar.res, borrar.next);
    expect(borrar.res.status).toHaveBeenCalledWith(200);
    expect(mocks.repo.unlinkMember).toHaveBeenCalledWith(1, 9);
    // La respuesta confirma la desvinculación real: `id_community`
    // vuelve null (no undefined ni el valor anterior).
    expect(borrar.res.json.mock.calls[0][0].data.member.id_community).toBeNull();

    // 404: desvincular a alguien que ya no está.
    mocks.repo.findMemberById.mockResolvedValue(null);
    const noMiembro = createHarness({ params: { communityId: "1", userId: "9" } });
    await noMiembro.controller.removeMember(noMiembro.req, noMiembro.res, noMiembro.next);
    expect(noMiembro.next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });
  });
});
