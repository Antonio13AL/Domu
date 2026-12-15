// Controlador de reservas de espacios comunes

import { BookingService } from "../services/bookingService.js";

export class BookingController {
  #bookingService;

  constructor() {
    this.#bookingService = new BookingService();
  }

  list = async (req, res, next) => {
    try {
      const { bookings, pagination } = await this.#bookingService.list(
        req.params.communityId,
        req.query,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { bookings, ...pagination },
      });
    } catch (error) {
      next(error);
    }
  };

  getAvailability = async (req, res, next) => {
    try {
      const { availability } = await this.#bookingService.getAvailability(
        req.params.communityId,
        req.query,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { availability },
      });
    } catch (error) {
      next(error);
    }
  };

  create = async (req, res, next) => {
    try {
      const { booking, quota } = await this.#bookingService.create(
        req.params.communityId,
        req.body,
        req.user.id,
      );

      // `quota: { used, limit }` solo si el espacio tiene cupo
      // semanal definido.
      return res.status(201).json({
        status: "success",
        data: quota !== undefined ? { booking, quota } : { booking },
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req, res, next) => {
    try {
      const { booking } = await this.#bookingService.getById(
        req.params.bookingId,
        req.user.id,
        req.user.role,
      );

      return res.status(200).json({
        status: "success",
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  };

  update = async (req, res, next) => {
    try {
      const { booking } = await this.#bookingService.update(
        req.params.bookingId,
        req.body,
        req.user.id,
        req.user.role,
      );

      return res.status(200).json({
        status: "success",
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  };

  changeStatus = async (req, res, next) => {
    try {
      const { booking } = await this.#bookingService.changeStatus(
        req.params.bookingId,
        req.body,
        req.user.id,
        req.user.role,
      );

      return res.status(200).json({
        status: "success",
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  };

  remove = async (req, res, next) => {
    try {
      const { booking } = await this.#bookingService.remove(
        req.params.bookingId,
        req.user.id,
        req.user.role,
      );

      return res.status(200).json({
        status: "success",
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  };
}
