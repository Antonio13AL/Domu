// Controlador de votaciones.

import { VoteService } from "../services/voteService.js";

export class VoteController {
  #voteService;

  constructor() {
    this.#voteService = new VoteService();
  }

  listVotes = async (req, res, next) => {
    try {
      const { votes, pagination } = await this.#voteService.listVotes(
        req.params.meetingId,
        req.query,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { votes, ...pagination },
      });
    } catch (error) {
      next(error);
    }
  };

  createVote = async (req, res, next) => {
    try {
      const { vote } = await this.#voteService.createVote(
        req.params.meetingId,
        req.body,
        req.user.id,
      );

      return res.status(201).json({
        status: "success",
        data: { vote },
      });
    } catch (error) {
      next(error);
    }
  };

  getVote = async (req, res, next) => {
    try {
      const { vote } = await this.#voteService.getVote(req.params.voteId, req.user.id);

      return res.status(200).json({
        status: "success",
        data: { vote },
      });
    } catch (error) {
      next(error);
    }
  };

  updateVote = async (req, res, next) => {
    try {
      const { vote } = await this.#voteService.updateVote(
        req.params.voteId,
        req.body,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { vote },
      });
    } catch (error) {
      next(error);
    }
  };

  changeVoteStatus = async (req, res, next) => {
    try {
      const { vote } = await this.#voteService.changeVoteStatus(
        req.params.voteId,
        req.body,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { vote },
      });
    } catch (error) {
      next(error);
    }
  };

  castVote = async (req, res, next) => {
    try {
      const { response } = await this.#voteService.castVote(
        req.params.voteId,
        req.body,
        req.user.id,
      );

      return res.status(201).json({
        status: "success",
        data: { response },
      });
    } catch (error) {
      next(error);
    }
  };

  getResults = async (req, res, next) => {
    try {
      // El servicio devuelve el recuento completo:
      // `census`, `abstentions` y `passed` además de los votos.
      const data = await this.#voteService.getResults(
        req.params.voteId,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data,
      });
    } catch (error) {
      next(error);
    }
  };
}
