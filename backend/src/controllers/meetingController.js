// Controlador de reuniones y asistencia.

import { MeetingService } from "../services/meetingService.js";

export class MeetingController {
  #meetingService;

  constructor() {
    this.#meetingService = new MeetingService();
  }

  listMeetings = async (req, res, next) => {
    try {
      const { meetings, pagination } = await this.#meetingService.listMeetings(
        req.params.communityId,
        req.query,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { meetings, ...pagination },
      });
    } catch (error) {
      next(error);
    }
  };

  createMeeting = async (req, res, next) => {
    try {
      const { meeting } = await this.#meetingService.createMeeting(
        req.params.communityId,
        req.body,
        req.user.id,
      );

      return res.status(201).json({
        status: "success",
        data: { meeting },
      });
    } catch (error) {
      next(error);
    }
  };

  getMeeting = async (req, res, next) => {
    try {
      const { meeting } = await this.#meetingService.getMeeting(
        req.params.meetingId,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { meeting },
      });
    } catch (error) {
      next(error);
    }
  };

  updateMeeting = async (req, res, next) => {
    try {
      const { meeting } = await this.#meetingService.updateMeeting(
        req.params.meetingId,
        req.body,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { meeting },
      });
    } catch (error) {
      next(error);
    }
  };

  changeMeetingStatus = async (req, res, next) => {
    try {
      const { meeting } = await this.#meetingService.changeMeetingStatus(
        req.params.meetingId,
        req.body,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { meeting },
      });
    } catch (error) {
      next(error);
    }
  };

  listAttendance = async (req, res, next) => {
    try {
      const { attendees } = await this.#meetingService.listAttendance(
        req.params.meetingId,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { attendees },
      });
    } catch (error) {
      next(error);
    }
  };

  confirmAttendance = async (req, res, next) => {
    try {
      const { attendance } = await this.#meetingService.confirmAttendance(
        req.params.meetingId,
        req.body,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { attendance },
      });
    } catch (error) {
      next(error);
    }
  };
}
