// =============================================================
// Tests unitarios de `src/models/Vote.js`.
// =============================================================
//
// Nivel: unitario — validación de votaciones (título, ventana de
// apertura/cierre), transiciones de estado, opción de voto del
// vecino y proyecciones. Sin Express ni MySQL.
// =============================================================

import { describe, expect, it } from "vitest";

import { VOTE_CREATE_FIELDS, VoteModel } from "../src/models/Vote.js";

// Ventana de votación válida (apertura antes del cierre) reutilizada
// por los tests.
const VENTANA = {
  opens_at: "2026-12-05 10:00:00",
  closes_at: "2026-12-06 10:00:00",
};

// Alta de votación: título, ventana en pareja y lista blanca de campos.
describe("Vote — validateVoteCreate", () => {
  // Solo título basta: descripción y ventana opcionales, y la ventana
  // anulable (null) también es válida.
  it("acepta el alta con solo título y con la ventana de votación completa", () => {
    expect(VoteModel.validateVoteCreate({ title: "Ampliación del parque" })).toEqual([]);
    expect(
      VoteModel.validateVoteCreate({
        title: "Ampliación del parque",
        description: "Incluye zonas infantiles",
        ...VENTANA,
      }),
    ).toEqual([]);
    // La ventana anulable (null) también es válida.
    expect(
      VoteModel.validateVoteCreate({ title: "T", opens_at: null, closes_at: null }),
    ).toEqual([]);
  });

  // O juntas o ninguna, y con apertura estrictamente anterior: una
  // ventana invertida o igual no tiene sentido.
  it("exige apertura y cierre a la vez y en orden cronológico", () => {
    expect(
      VoteModel.validateVoteCreate({ title: "T", opens_at: VENTANA.opens_at }),
    ).toContain("opens_at y closes_at deben indicarse juntos.");
    expect(
      VoteModel.validateVoteCreate({
        title: "T",
        opens_at: "2026-12-06 10:00:00",
        closes_at: "2026-12-05 10:00:00",
      }),
    ).toContain("opens_at debe ser anterior a closes_at.");
    expect(
      VoteModel.validateVoteCreate({
        title: "T",
        opens_at: "2026-12-05 10:00:00",
        closes_at: "2026-12-05 10:00:00",
      }),
    ).toContain("opens_at debe ser anterior a closes_at.");
  });

  // Literal de formato de la ventana; `status` queda fuera de la lista
  // blanca porque el ciclo de vida lo gestiona el servidor.
  it("valida el formato de la ventana y los campos de texto", () => {
    expect(
      VoteModel.validateVoteCreate({ title: "T", opens_at: "05/12/2026 10:00", closes_at: "2026-12-06" }),
    ).toContain("opens_at no tiene un formato válido (YYYY-MM-DD HH:mm:ss).");
    expect(VoteModel.validateVoteCreate({})).toContain("El título es obligatorio.");
    expect(
      VoteModel.validateVoteCreate({ title: "T", description: 7 }),
    ).toContain('El campo "descripción" debe ser texto.');
    expect(
      VoteModel.validateVoteCreate({ ...VENTANA, status: "OPEN" }),
    ).toContain('El campo "status" no está permitido.');
    expect(VOTE_CREATE_FIELDS).not.toContain("status");
  });
});

// Edición, apertura/cierre y respuesta del vecino: cada uno con su
// campo y su enum.
describe("Vote — validateVoteUpdate, estado y respuesta", () => {
  // Revalida lo presente con las mismas reglas del alta (formato de
  // ventana y tipo de descripción incluidos).
  it("validateVoteUpdate exige al menos un campo y revalida los presentes", () => {
    expect(VoteModel.validateVoteUpdate({})).toEqual([
      "Debe indicar al menos un campo a actualizar.",
    ]);
    expect(VoteModel.validateVoteUpdate({ title: "Título nuevo" })).toEqual([]);
    expect(
      VoteModel.validateVoteUpdate({ opens_at: "no-fecha" }),
    ).toContain("opens_at no tiene un formato válido (YYYY-MM-DD HH:mm:ss).");
    expect(
      VoteModel.validateVoteUpdate({ description: 3 }),
    ).toContain('El campo "descripción" debe ser texto.');
  });

  // Solo DRAFT/OPEN/CLOSED en `status`; `state` es el nombre del campo en
  // otras entidades, aquí no vale.
  it("validateVoteStatusChange admite solo DRAFT, OPEN o CLOSED", () => {
    expect(
      VoteModel.validateVoteStatusChange({ status: "ARCHIVED" }),
    ).toContain("El estado de la votación debe ser DRAFT, OPEN o CLOSED.");
    expect(
      VoteModel.validateVoteStatusChange({ state: "OPEN" }),
    ).toContain('El campo "state" no está permitido.');
    expect(VoteModel.validateVoteStatusChange({ status: "OPEN" })).toEqual([]);
  });

  // El vecino vota con `vote_option` (AGREE/DISAGREE/NULL); `option` no
  // es el nombre del campo y se rechaza.
  it("validateVoteResponse admite AGREE, DISAGREE o NULL", () => {
    expect(VoteModel.validateVoteResponse({ vote_option: "AGREE" })).toEqual([]);
    expect(VoteModel.validateVoteResponse({ vote_option: "MAYBE" })).toContain(
      "La opción de voto debe ser AGREE, DISAGREE o NULL.",
    );
    expect(VoteModel.validateVoteResponse({ option: "AGREE" })).toContain(
      'El campo "option" no está permitido.',
    );
  });
});

// Normalización de votación y respuesta para la API.
describe("Vote — proyecciones seguras", () => {
  // ids string → number, `vote_results` fuera de la proyección (no forma
  // parte de la respuesta) y null cuando no hay fila.
  it("toSafeVote y toSafeResponse normalizan ids y devuelven null sin fila", () => {
    const vote = VoteModel.toSafeVote({
      id_vote: "4",
      id_meeting: "2",
      created_by: "7",
      title: "Ampliación",
      description: null,
      status: "DRAFT",
      opens_at: null,
      closes_at: null,
      created_at: "2026-11-11 10:00:00",
      updated_at: "2026-11-11 10:00:00",
    });

    expect(vote.id_vote).toBe(4);
    expect(vote.id_meeting).toBe(2);
    expect(vote.created_by).toBe(7);
    expect(vote.description).toBeNull();
    expect(vote).not.toHaveProperty("vote_results");
    expect(VoteModel.toSafeVote(null)).toBeNull();

    expect(VoteModel.toSafeResponse({
      id_vote: "4",
      id_user: "7",
      vote_option: "AGREE",
      created_at: "2026-12-05 11:00:00",
    })).toEqual({
      id_vote: 4,
      id_user: 7,
      vote_option: "AGREE",
      created_at: "2026-12-05 11:00:00",
    });
    expect(VoteModel.toSafeResponse(null)).toBeNull();
  });
});
