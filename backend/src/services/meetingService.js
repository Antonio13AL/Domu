// Servicio de reuniones y asistencia.

import { AppError } from "../utils/AppError.js";
import { MeetingStatus, isMeetingStatus } from "../enums/State.js";
import { MEETING_SORT_FIELDS, MeetingModel } from "../models/Meeting.js";
import {
  currentTimestamp,
  formatDate,
  formatTime,
  isSchedulePast,
  normalizeDate,
  normalizeTime,
} from "../utils/datetime.js";
import { buildPagination, parseListParams } from "../utils/pagination.js";
import { MeetingRepository } from "../repositories/meetingRepository.js";
import { MembershipService } from "./membershipService.js";

/**
   * Transiciones de estado admitidas en una reunión.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const MEETING_TRANSITIONS = Object.freeze({
  [MeetingStatus.SCHEDULED]: [MeetingStatus.IN_PROGRESS, MeetingStatus.CANCELLED],
  [MeetingStatus.IN_PROGRESS]: [MeetingStatus.COMPLETED, MeetingStatus.CANCELLED],
  [MeetingStatus.COMPLETED]: [],
  [MeetingStatus.CANCELLED]: [],
});

export class MeetingService {
  #meetingRepository;
  #membership;

  constructor() {
    this.#meetingRepository = new MeetingRepository();
    this.#membership = new MembershipService();
  }

  /**
   * Convertir un segmento de ruta en identificador válido.
   * @param {unknown} value - Valor de `req.params`.
   * @param {string} field - Nombre del parámetro (para el mensaje).
   * @param {string} label - Nombre visible del recurso.
   * @returns {number} Identificador positivo.
   * @throws {AppError} 400 si el identificador no es numérico.
   */
  #parseId(value, field, label) {
    const raw = typeof value === "string" ? value.trim() : "";
    const id = /^\d{1,16}$/.test(raw) ? Number(raw) : NaN;

    if (!Number.isSafeInteger(id) || id < 1) {
      throw AppError.validation(`El identificador de ${label} no es válido.`, {
        field,
        received: String(value),
      });
    }

    return id;
  }

  /**
   * Recuperar una reunión o fallar con 404.
   * @param {number} meetingId - `meetings.id_meeting`.
   * @returns {Promise<object>} Fila de `meetings`.
   * @throws {AppError} 404 si no existe.
   */
  async #loadMeeting(meetingId) {
    const meeting = await this.#meetingRepository.findById(meetingId);

    if (!meeting) {
      throw AppError.notFound("La reunión solicitada no existe.");
    }

    return meeting;
  }

  /**
   * Aplicar las reglas de edición según el estado.
   * @param {object} meeting - Fila de `meetings`.
   * @param {object} body - Cuerpo ya validado.
   * @returns {void}
   * @throws {AppError} 409 si el estado no permite la edición.
   */
  #assertMeetingEditable(meeting, body) {
    const keys = Object.keys(body);

    if (meeting.state === MeetingStatus.CANCELLED) {
      throw AppError.conflict("La reunión está cancelada y no admite cambios.");
    }

    if (meeting.state === MeetingStatus.COMPLETED) {
      if (!keys.every((key) => key === "minutes")) {
        throw AppError.conflict(
          "La reunión está completada: solo puede modificarse el acta.",
        );
      }
      return;
    }

    if (keys.includes("minutes")) {
      throw AppError.conflict("El acta solo puede guardarse cuando la reunión está cerrada.");
    }
  }

  /**
   * Listado paginado de reuniones de una comunidad (`GET /meetings/communities/:communityId`).
   * @param {unknown} communityId - `req.params.communityId`.
   * @param {object} query - `req.query`.
   * @param {number} requesterId - `req.user.id`.
   * @returns {Promise<{ meetings: object[], pagination: object }>}
   * @throws {AppError} 400 si un filtro no vale, 403 si no pertenece.
   */
  async listMeetings(communityId, query = {}, requesterId) {
    const id = this.#parseId(communityId, "communityId", "comunidad");
    await this.#meetingRepository.advanceMeetingStates();
    await this.#membership.assertCommunityMember(requesterId, id);

    const params = parseListParams(query, {
      allowed: MEETING_SORT_FIELDS,
      defaultField: "date",
      defaultOrder: "asc",
    });

    const filters = {};

    if (query.state !== undefined && query.state !== "") {
      if (typeof query.state !== "string" || !isMeetingStatus(query.state)) {
        throw AppError.validation("El filtro state no es válido.", {
          field: "state",
          received: Array.isArray(query.state) ? "[]" : String(query.state),
        });
      }
      filters.state = query.state;
    }

    const [total, rows] = await Promise.all([
      this.#meetingRepository.countByCommunity(id, filters),
      this.#meetingRepository.findByCommunityId(id, { ...params, ...filters }),
    ]);

    return {
      meetings: rows.map((row) => MeetingModel.toSafeMeeting(row)),
      pagination: buildPagination({ page: params.page, limit: params.limit, total }),
    };
  }

  /**
   * Crear una reunión (`POST /meetings/communities/:communityId`).
   * @param {unknown} communityId - `req.params.communityId`.
   * @param {object} input - `req.body`.
   * @param {number} requesterId - `req.user.id`.
   * @returns {Promise<{ meeting: object }>} Recién creada (`SCHEDULED`).
   * @throws {AppError} 400 si los datos no valen, 403 si no es el presidente.
   */
  async createMeeting(communityId, input, requesterId) {
    const id = this.#parseId(communityId, "communityId", "comunidad");
    const user = await this.#membership.assertCommunityMember(requesterId, id);
    this.#membership.assertPresident(user);

    const errors = MeetingModel.validateMeetingCreate(input);
    if (errors.length > 0) {
      throw AppError.validation("Los datos de la reunión no son válidos.", { errors });
    }

    const body = input;
    const meetingId = await this.#meetingRepository.createMeeting({
      idCommunity: id,
      date: normalizeDate(body.date),
      startTime: normalizeTime(body.start_time),
      endTime: normalizeTime(body.end_time),
      title: body.title.trim(),
      agenda: typeof body.agenda === "string" && body.agenda.trim() !== "" ? body.agenda : null,
      // Tipo de convocatoria: por defecto ordinaria.
      type: typeof body.type === "string" ? body.type : "ORDINARY",
    });

    const created = await this.#loadMeeting(meetingId);
    return { meeting: MeetingModel.toSafeMeeting(created) };
  }

  /**
   * Detalle y acta (`GET /meetings/:meetingId`).
   * @param {unknown} meetingId - `req.params.meetingId`.
   * @param {number} requesterId - `req.user.id`.
   * @returns {Promise<{ meeting: object }>}
   * @throws {AppError} 400, 403 o 404.
   */
  async getMeeting(meetingId, requesterId) {
    const id = this.#parseId(meetingId, "meetingId", "reunión");
    await this.#meetingRepository.advanceMeetingStates();
    const meeting = await this.#loadMeeting(id);
    await this.#membership.assertCommunityMember(requesterId, Number(meeting.id_community));

    return { meeting: MeetingModel.toSafeMeeting(meeting) };
  }

  /**
   * Editar una reunión (`PATCH /meetings/:meetingId`).
   * @param {unknown} meetingId - `req.params.meetingId`.
   * @param {object} input - `req.body`.
   * @param {number} requesterId - `req.user.id`.
   * @returns {Promise<{ meeting: object }>} Reunión actualizada.
   * @throws {AppError} 400, 403 o 409.
   */
  async updateMeeting(meetingId, input, requesterId) {
    const id = this.#parseId(meetingId, "meetingId", "reunión");
    await this.#meetingRepository.advanceMeetingStates();
    const meeting = await this.#loadMeeting(id);
    const user = await this.#membership.assertCommunityMember(
      requesterId,
      Number(meeting.id_community),
    );
    this.#membership.assertPresident(user);

    const errors = MeetingModel.validateMeetingUpdate(input);
    if (errors.length > 0) {
      throw AppError.validation("Los datos de la reunión no son válidos.", { errors });
    }

    const body = input;
    this.#assertMeetingEditable(meeting, body);

    const fields = {};
    if (body.date !== undefined) fields.date = normalizeDate(body.date);
    if (body.start_time !== undefined) fields.start_time = normalizeTime(body.start_time);
    if (body.end_time !== undefined) fields.end_time = normalizeTime(body.end_time);
    if (body.title !== undefined) fields.title = body.title.trim();
    if (body.agenda !== undefined) {
      fields.agenda = body.agenda === null || body.agenda === "" ? null : body.agenda;
    }
    if (body.minutes !== undefined) {
      fields.minutes = body.minutes === null || body.minutes === "" ? null : body.minutes;
    }
    if (body.type !== undefined) {
      // Tipo de convocatoria; `number` no es editable.
      fields.type = body.type;
    }

    // `chk_meetings_time` exige start_time < end_time sobre el par
    // definitivo (cuerpo + fila guardada).
    const finalStart = formatTime(fields.start_time ?? meeting.start_time);
    const finalEnd = formatTime(fields.end_time ?? meeting.end_time);
    if (!(finalStart < finalEnd)) {
      throw AppError.validation("La hora de finalización debe ser posterior a la de inicio.", {
        field: "end_time",
      });
    }
    // El horario definitivo (cuerpo + fila guardada) no puede ser
    // anterior al momento actual.
    const finalDate = formatDate(fields.date ?? meeting.date);
    if (isSchedulePast(finalDate, finalStart)) {
      throw AppError.validation(
        "La junta no puede programarse en un horario pasado: elige una fecha y hora posteriores a la actual.",
        { field: "date" },
      );
    }

    await this.#meetingRepository.updateMeeting(id, fields);
    const updated = await this.#loadMeeting(id);

    return { meeting: MeetingModel.toSafeMeeting(updated) };
  }

  /**
   * Cambiar el estado de una reunión (`PATCH /meetings/:meetingId/status`).
   * @param {unknown} meetingId - `req.params.meetingId`.
   * @param {object} input - `req.body`.
   * @param {number} requesterId - `req.user.id`.
   * @returns {Promise<{ meeting: object }>} Reunión actualizada.
   * @throws {AppError} 400, 403 o 409 (transición inválida).
   */
  async changeMeetingStatus(meetingId, input, requesterId) {
    const id = this.#parseId(meetingId, "meetingId", "reunión");
    const meeting = await this.#loadMeeting(id);
    const user = await this.#membership.assertCommunityMember(
      requesterId,
      Number(meeting.id_community),
    );
    this.#membership.assertPresident(user);

    const errors = MeetingModel.validateMeetingStatusChange(input);
    if (errors.length > 0) {
      throw AppError.validation("Los datos de estado no son válidos.", { errors });
    }

    const next = input.state;
    const current = meeting.state;

    if (current === next) {
      throw AppError.conflict("La reunión ya está en ese estado.");
    }

    const allowed = MEETING_TRANSITIONS[current] ?? [];
    if (!allowed.includes(next)) {
      throw AppError.conflict(`No se puede pasar de ${current} a ${next}.`);
    }

    await this.#meetingRepository.advanceMeetingStates();
    await this.#meetingRepository.changeMeetingStatus(id, next);
    const updated = await this.#loadMeeting(id);

    return { meeting: MeetingModel.toSafeMeeting(updated) };
  }

  /**
   * Listado de asistencia (`GET /meetings/:meetingId/attendance`).
   * @param {unknown} meetingId - `req.params.meetingId`.
   * @param {number} requesterId - `req.user.id`.
   * @returns {Promise<{ attendees: object[] }>}
   * @throws {AppError} 400, 403 o 404.
   */
  async listAttendance(meetingId, requesterId) {
    const id = this.#parseId(meetingId, "meetingId", "reunión");
    const meeting = await this.#loadMeeting(id);
    const user = await this.#membership.assertCommunityMember(
      requesterId,
      Number(meeting.id_community),
    );
    this.#membership.assertPresident(user);

    const rows = await this.#meetingRepository.listAttendees(id, Number(meeting.id_community));

    return {
      attendees: rows.map((row) =>
        MeetingModel.toSafeAttendance({ ...row, id_meeting: id }),
      ),
    };
  }

  /**
   * Confirmar la asistencia del propio vecino (`PUT /meetings/:meetingId/attendance`).
   * @param {unknown} meetingId - `req.params.meetingId`.
   * @param {object} input - `req.body`.
   * @param {number} requesterId - `req.user.id`.
   * @returns {Promise<{ attendance: object }>}
   * @throws {AppError} 400, 403, 404 o 409.
   */
  async confirmAttendance(meetingId, input, requesterId) {
    const id = this.#parseId(meetingId, "meetingId", "reunión");
    const meeting = await this.#loadMeeting(id);
    const user = await this.#membership.assertCommunityMember(
      requesterId,
      Number(meeting.id_community),
    );

    const errors = MeetingModel.validateAttendanceConfirmation(input);
    if (errors.length > 0) {
      throw AppError.validation("Los datos de asistencia no son válidos.", { errors });
    }

    if (meeting.state === MeetingStatus.CANCELLED) {
      throw AppError.conflict("La reunión está cancelada y no admite confirmación de asistencia.");
    }

    const userId = Number(user.id_user);
    await this.#meetingRepository.upsertAttendance(
      id,
      userId,
      input.attendance_status,
      currentTimestamp(),
    );

    const row = await this.#meetingRepository.findAttendance(id, userId);
    return { attendance: MeetingModel.toSafeAttendance(row) };
  }
}
