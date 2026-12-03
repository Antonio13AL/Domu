// =============================================================
// Tests unitarios de `src/models/Community.js`.
// =============================================================
//
// Nivel: unitario — validación de comunidades, invitaciones y
// vinculación de miembros. Sin Express ni MySQL.
// =============================================================

import { describe, expect, it } from "vitest";

import { CommunityModel } from "../src/models/Community.js";

// Alta válida de referencia con los cuatro campos obligatorios.
const CREATE_VALIDO = {
  name: "Residencial Almendros",
  address: "Calle Olmo 12",
  city: "Madrid",
  postal_code: "28013",
};

// Reglas de alta de comunidad: obligatorios, código postal, invite_code
// y lista blanca.
describe("Community — validateCreate", () => {
  // invite_code opcional: ausente, con valor válido o null —los tres casos
  // deben pasar sin errores.
  it("acepta el alta completa y la que trae invite_code válido", () => {
    expect(CommunityModel.validateCreate(CREATE_VALIDO)).toEqual([]);
    expect(CommunityModel.validateCreate({ ...CREATE_VALIDO, invite_code: "Ab12Cd34" })).toEqual(
      [],
    );
    expect(CommunityModel.validateCreate({ ...CREATE_VALIDO, invite_code: null })).toEqual([]);
  });

  // Los cuatro obligatorios fallan a la vez en un solo array: el alta
  // reporta todos los fallos de una.
  it("acumula los cuatro campos obligatorios cuando faltan", () => {
    const errors = CommunityModel.validateCreate({});
    expect(errors).toContain("El nombre es obligatorio.");
    // Nota: el modelo construye el mensaje con «El» + etiqueta, tal y como
    // está redactado en `src/models/Community.js`.
    expect(errors).toContain("El dirección es obligatorio.");
    expect(errors).toContain("El ciudad es obligatorio.");
    expect(errors).toContain("El código postal es obligatorio.");
  });

  // 4-10 dígitos exactamente: «2801A» (letra) y «28» (corto) caen con el
  // mismo literal.
  it("valida el formato del código postal (4-10 dígitos)", () => {
    expect(
      CommunityModel.validateCreate({ ...CREATE_VALIDO, postal_code: "2801A" }),
    ).toContain("El código postal debe contener entre 4 y 10 dígitos.");
    expect(
      CommunityModel.validateCreate({ ...CREATE_VALIDO, postal_code: "28" }),
    ).toContain("El código postal debe contener entre 4 y 10 dígitos.");
  });

  // invite_code mide 4-12 alfanuméricos; `is_active` no se toca en el alta
  // (se cambia aparte, en validateStatusChange).
  it("valida el código de invitación y rechaza campos fuera de la lista blanca", () => {
    expect(
      CommunityModel.validateCreate({ ...CREATE_VALIDO, invite_code: "ab-" }),
    ).toContain(
      "El código de invitación debe tener entre 4 y 12 caracteres alfanuméricos.",
    );
    const errors = CommunityModel.validateCreate({ ...CREATE_VALIDO, is_active: true });
    expect(errors).toContain('El campo "is_active" no está permitido.');
  });
});

// Edición, activación y rotación de invitación: tres operaciones con
// listas blancas distintas.
describe("Community — validateUpdate, validateStatusChange e invitaciones", () => {
  // Solo los campos enviados se revalidan, y `invite_code` no es editable
  // (su rotación tiene validador propio).
  it("validateUpdate exige al menos un campo y revalida cada uno presente", () => {
    expect(CommunityModel.validateUpdate({})).toEqual([
      "Debe indicar al menos un campo para actualizar.",
    ]);
    expect(CommunityModel.validateUpdate({ name: "Nuevo nombre" })).toEqual([]);
    expect(
      CommunityModel.validateUpdate({ postal_code: "abc" }),
    ).toContain("El código postal debe contener entre 4 y 10 dígitos.");
    expect(
      CommunityModel.validateUpdate({ invite_code: "NO-VALIDO" }),
    ).toContain('El campo "invite_code" no está permitido.');
  });

  // Booleano estricto: «true» como string se rechaza, para que un query
  // param no active la comunidad por accidente.
  it("validateStatusChange exige un booleano estricto para is_active", () => {
    expect(CommunityModel.validateStatusChange({ is_active: false })).toEqual([]);
    expect(CommunityModel.validateStatusChange({ is_active: "true" })).toContain(
      "El campo is_active debe ser true o false.",
    );
    expect(CommunityModel.validateStatusChange({})).toContain(
      "El campo is_active debe ser true o false.",
    );
  });

  // Rotar con código nuevo válido o sin cuerpo (regenerar el actual); un
  // código demasiado corto se rechaza.
  it("validateInviteRotation admite rotar con un código nuevo válido", () => {
    expect(CommunityModel.validateInviteRotation({})).toEqual([]);
    expect(CommunityModel.validateInviteRotation({ invite_code: "Nuevo1234" })).toEqual([]);
    expect(
      CommunityModel.validateInviteRotation({ invite_code: "x" }),
    ).toContain(
      "El código de invitación debe tener entre 4 y 12 caracteres alfanuméricos.",
    );
  });
});

// Vinculación y edición de vecinos dentro de la comunidad.
describe("Community — miembros", () => {
  // id_user debe ser positivo (0 y negativos no identifican a nadie) y la
  // vivienda se limita a 50 caracteres.
  it("validateMemberLink exige id_user positivo y valida la vivienda", () => {
    expect(CommunityModel.validateMemberLink({ id_user: 5 })).toEqual([]);
    expect(CommunityModel.validateMemberLink({})).toContain(
      "El identificador de usuario es obligatorio y debe ser un número positivo.",
    );
    expect(CommunityModel.validateMemberLink({ id_user: -1 })).toContain(
      "El identificador de usuario es obligatorio y debe ser un número positivo.",
    );
    expect(
      CommunityModel.validateMemberLink({ id_user: 5, housing: "x".repeat(51) }),
    ).toContain("La vivienda no puede superar los 50 caracteres.");
  });

  // Desde aquí solo se edita `housing`; `id_user` es inmutable y se rechaza
  // si llega.
  it("validateMemberUpdate permite editar solo housing", () => {
    expect(CommunityModel.validateMemberUpdate({})).toEqual([
      "Debe indicar al menos un campo para actualizar.",
    ]);
    expect(CommunityModel.validateMemberUpdate({ housing: "Ático" })).toEqual([]);
    expect(
      CommunityModel.validateMemberUpdate({ id_user: 5 }),
    ).toContain('El campo "id_user" no está permitido.');
  });
});

// Proyección de comunidad hacia las respuestas.
describe("Community — toSafeCommunity", () => {
  // `is_active` 1/true → booleano; sin invite_code ni is_active en la fila
  // no se inventan (clave ausente, no undefined).
  it("proyecta la fila, convierte is_active 1/true a booleano y no filtra de más", () => {
    const safe = CommunityModel.toSafeCommunity({
      id_community: 1,
      name: "Almendros",
      address: "Olmo 12",
      city: "Madrid",
      postal_code: "28013",
      invite_code: "Ab12",
      is_active: 1,
      created_at: "2026-11-11 10:00:00",
      updated_at: "2026-11-11 10:00:00",
    });

    expect(safe.is_active).toBe(true);
    expect(safe.invite_code).toBe("Ab12");
    expect(CommunityModel.toSafeCommunity({ ...safe, is_active: 0 }).is_active).toBe(false);

    // Sin invite_code en la fila (listados públicos) no se inventa ninguno.
    const sinSecretos = CommunityModel.toSafeCommunity({
      id_community: 2,
      name: "Pinos",
      address: "Pinar 4",
      city: "Segovia",
      postal_code: "40001",
    });
    expect(sinSecretos).not.toHaveProperty("invite_code");
    expect(sinSecretos).not.toHaveProperty("is_active");
    expect(CommunityModel.toSafeCommunity(null)).toBeNull();
  });
});
