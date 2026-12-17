// Rutas de votaciones.
//
// | Método | Ruta                            | Rol             | Descripción                 |
// | ------ | ------------------------------- | --------------- | --------------------------- |
// | GET    | /votes/meetings/:meetingId      | Miembro/Admin   | Listar votaciones           |
// | POST   | /votes/meetings/:meetingId      | Admin           | Crear votación              |
// | GET    | /votes/:voteId                  | Miembro/Admin   | Detalle                     |
// | PATCH  | /votes/:voteId                  | Admin           | Editar en `DRAFT`           |
// | PATCH  | /votes/:voteId/status           | Admin           | Abrir/cerrar                |
// | POST   | /votes/:voteId/responses        | Miembro         | Votar                       |
// | GET    | /votes/:voteId/results          | Admin/Miembro   | Resultados (vecino: CLOSED) |

import { Router } from "express";

import { VoteController } from "../controllers/voteController.js";
import { authenticateToken, authorizeRoles } from "../middlewares/auth.js";

const router = Router();
const controller = new VoteController();

// `authorizeRoles` valida su configuración en construcción y solo
// admite roles existentes del enum `Role`.
const presidentOnly = authorizeRoles(["PRESIDENT"]);

// Votaciones de una reunión → `/votes/meetings/:meetingId`
router.get("/meetings/:meetingId", authenticateToken, controller.listVotes);
router.post(
  "/meetings/:meetingId",
  authenticateToken,
  presidentOnly,
  controller.createVote,
);

// Votación → `/votes/:voteId`
router.get("/:voteId/results", authenticateToken, controller.getResults);
router.get("/:voteId", authenticateToken, controller.getVote);

router.patch(
  "/:voteId/status",
  authenticateToken,
  presidentOnly,
  controller.changeVoteStatus,
);
router.patch(
  "/:voteId",
  authenticateToken,
  presidentOnly,
  controller.updateVote,
);

// Cualquier miembro emite voto (vecino o presidencia): `castVote`
// valida la pertenencia a la comunidad, no el rol.
router.post(
  "/:voteId/responses",
  authenticateToken,
  controller.castVote,
);

export default router;
