// =============================================================
// Tests unitarios de `src/models/User.js`.
// =============================================================
//
// Nivel: unitario — validación de registro, login, cambio de
// contraseña y proyección segura (nunca password). Sin Express ni
// MySQL: se alimenta solo de objetos planos.
// =============================================================

import { describe, expect, it } from "vitest";

import { UserModel, USER_REGISTER_FIELDS } from "../src/models/User.js";

// Registro válido de referencia: cada test posterior sustituye un campo
// con spread para aislar su fallo.
const REGISTRO_VALIDO = {
  name: "Ana",
  surname: "García López",
  email: "ana.garcia@domu.es",
  password: "Vecino1234!",
  phone: "600123456",
};

// Política de contraseña: longitud, mezcla de letras y dígitos, y tope en bytes.
describe("User — isValidPassword", () => {
  // El tope son 72 bytes porque bcrypt trunca a partir de ahí: 71+1 dígito
  // pasa y 72+1 no, para no aceptar contraseñas que se guardan truncadas.
  it("exige longitud ≥ 8, al menos una letra y un número, y ≤ 72 bytes", () => {
    expect(UserModel.isValidPassword("Vecino1234!")).toBe(true);
    expect(UserModel.isValidPassword("abcdefgh1")).toBe(true); // minúsculas + dígito
    expect(UserModel.isValidPassword("abcdefg")).toBe(false); // sin número
    expect(UserModel.isValidPassword("12345678")).toBe(false); // sin letra
    expect(UserModel.isValidPassword("Abc1")).toBe(false); // corta
    expect(UserModel.isValidPassword("a".repeat(71) + "1")).toBe(true); // 72 bytes
    expect(UserModel.isValidPassword("a".repeat(72) + "1")).toBe(false); // 73 bytes
    expect(UserModel.isValidPassword(12345678)).toBe(false); // no string
  });
});

// Alta de usuario: valida y acumula errores en un array (vacío = sin
// errores), nunca lanza excepciones.
describe("User — validateRegister", () => {
  // phone y demás opcionales pueden faltar: la ausencia no es error, solo
  // lo obligatorio y lo mal formado.
  it("acepta un registro completo bien formado", () => {
    expect(UserModel.validateRegister(REGISTRO_VALIDO)).toEqual([]);
    // `phone`, `invite_code` y campos opcionales ausentes también son válidos.
    expect(
      UserModel.validateRegister({
        name: "Ana",
        surname: "García",
        email: "a@b.es",
        password: "Vecino1234!",
      }),
    ).toEqual([]);
  });

  // Los literales son exactos: el formulario los muestra tal cual, así que
  // un retoque de redacción rompería estos contains.
  it("acumula los mensajes de los campos obligatorios ausentes", () => {
    const errors = UserModel.validateRegister({});
    expect(errors).toContain("El nombre es obligatorio.");
    expect(errors).toContain("Los apellidos son obligatorios.");
    expect(errors).toContain("El correo electrónico es obligatorio.");
    expect(errors).toContain(
      "La contraseña debe tener al menos 8 caracteres e incluir una letra y un número.",
    );
  });

  // Cada campo con su mensaje propio; el spread mantiene el resto del
  // registro válido para aislar el campo que falla.
  it("valida el formato del correo y del teléfono", () => {
    expect(
      UserModel.validateRegister({ ...REGISTRO_VALIDO, email: "no-es-correo" }),
    ).toContain("El correo electrónico no tiene un formato válido.");
    expect(
      UserModel.validateRegister({ ...REGISTRO_VALIDO, phone: "abc" }),
    ).toContain("El teléfono no tiene un formato válido.");
  });

  // invite_code es opcional pero, cuando viene, mide 4-12 alfanuméricos:
  // «Ab12» está en el límite inferior y debe pasar.
  it("valida el código de invitación cuando viene presente", () => {
    expect(
      UserModel.validateRegister({ ...REGISTRO_VALIDO, invite_code: "ab" }),
    ).toContain(
      "El código de invitación debe tener entre 4 y 12 caracteres alfanuméricos.",
    );
    expect(
      UserModel.validateRegister({ ...REGISTRO_VALIDO, invite_code: "Ab12" }),
    ).toEqual([]);
  });

  // Anti mass-assignment: un `role` enviado por el cliente se reporta como
  // error y además se comprueba que no está ni en la lista blanca.
  it("rechaza campos fuera de la lista blanca (anti mass-assignment)", () => {
    const errors = UserModel.validateRegister({ ...REGISTRO_VALIDO, role: "PRESIDENT" });
    expect(errors).toContain('El campo "role" no está permitido.');
    expect(USER_REGISTER_FIELDS).not.toContain("role");
  });
});

// Login y cambio de contraseña: solo la forma; comparar hashes es trabajo
// del servicio con bcrypt.
describe("User — validateLogin y validatePasswordChange", () => {
  // Ni compara la contraseña ni busca el usuario aquí: eso vive en el
  // servicio, después de validar la entrada.
  it("validateLogin solo exige correo y contraseña bien formados", () => {
    expect(UserModel.validateLogin({ email: "ana@domu.es", password: "Vecino1234!" })).toEqual(
      [],
    );
    expect(UserModel.validateLogin({})).toEqual([
      "El correo electrónico es obligatorio.",
      "La contraseña es obligatoria.",
    ]);
    expect(UserModel.validateLogin({ email: "mal", password: "x" })).toContain(
      "El correo electrónico no tiene un formato válido.",
    );
  });

  // La nueva aplica la política completa del registro; la actual solo se
  // exige presente (la compara el servicio con el hash guardado).
  it("validatePasswordChange exige la actual y aplica la política a la nueva", () => {
    expect(
      UserModel.validatePasswordChange({
        current_password: "Vecino1234!",
        new_password: "NuevoVecino1234!",
      }),
    ).toEqual([]);
    expect(
      UserModel.validatePasswordChange({ current_password: "", new_password: "Nuevo1234!" }),
    ).toContain("La contraseña actual es obligatoria.");
    expect(
      UserModel.validatePasswordChange({ current_password: "Vieja1234!", new_password: "123" }),
    ).toContain(
      "La nueva contraseña debe tener al menos 8 caracteres e incluir una letra y un número.",
    );
  });
});

// Proyección segura hacia las respuestas: nunca debe salir un hash ni
// una columna no prevista.
describe("User — toSafeUser", () => {
  // Lista exacta de claves: una columna de más en la proyección la
  // delataría este toEqual; password_hash va inyectado a propósito para
  // cazar fugas.
  it("proyecta solo campos públicos y nunca filtra el hash de contraseña", () => {
    const row = {
      id_user: 7,
      name: "Ana",
      surname: "García",
      email: "ana@domu.es",
      phone: "600123456",
      role: "PRESIDENT",
      id_community: 1,
      housing: "3ºB",
      password_hash: "$2a$12$secreto",
      is_active: 1,
      created_at: "2026-11-08 10:00:00",
    };

    const safe = UserModel.toSafeUser(row);

    expect(safe).not.toHaveProperty("password_hash");
    expect(Object.keys(safe).sort()).toEqual([
      "created_at",
      "email",
      "housing",
      "id_community",
      "id_user",
      "is_active",
      "name",
      "phone",
      "role",
      "surname",
    ]);
    // `is_active` llega como 0/1 de MySQL y sale como booleano.
    expect(safe.is_active).toBe(true);
    expect(UserModel.toSafeUser({ ...row, is_active: 0 }).is_active).toBe(false);
    expect(UserModel.toSafeUser(null)).toBeNull();
  });

  // Las filas de auth no traen esas columnas: la proyección debe omitirlas,
  // no inventarlas como undefined.
  it("omite is_active y created_at si la fila no los trae (flujos de auth)", () => {
    const safe = UserModel.toSafeUser({
      id_user: 1,
      name: "Ana",
      surname: "García",
      email: "ana@domu.es",
      phone: null,
      role: "NEIGHBOR",
      id_community: 1,
      housing: null,
    });

    expect(safe).not.toHaveProperty("is_active");
    expect(safe).not.toHaveProperty("created_at");
    expect(safe.phone).toBeNull();
  });
});
