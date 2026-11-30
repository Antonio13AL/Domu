// =============================================================
// Rutas de votaciones.
// =============================================================
//
// Se monta en `/votes` (el prefijo lo aporta `index.js`), así que
// aquí solo se declaran rutas relativas a ese prefijo. El
// listado y la creación son un subrecurso de la reunión; el resto
// operan sobre la votación. Las de reunión y asistencia están en
// `meetingRoutes.js`.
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
//
// Las etiquetas de rol son:
// «Miembro» = NEIGHBOR y «Admin» = PRESIDENT. Las rutas «Miembro/
// Admin» solo exigen token: la pertenencia a la comunidad se
// comprueba en el servicio, que es donde está la fila `users`.
//
// Sin lógica de negocio: solo middlewares y controlador. El rol se
// comprueba aquí (defensa en profundidad) y otra vez en el servicio.
// =============================================================

import { Router } from "express";

import { VoteController } from "../controllers/voteController.js";
import { authenticateToken, authorizeRoles } from "../middlewares/auth.js";

const router = Router();
const controller = new VoteController();

// `authorizeRoles` valida su configuración en construcción y solo
// admite roles existentes del enum `Role`.
const presidentOnly = authorizeRoles(["PRESIDENT"]);
const neighborOnly = authorizeRoles(["NEIGHBOR"]);

// -------------------------------------------------------------
// Votaciones de una reunión → `/votes/meetings/:meetingId`
// -------------------------------------------------------------
router.get("/meetings/:meetingId", authenticateToken, controller.listVotes);
router.post(
  "/meetings/:meetingId",
  authenticateToken,
  presidentOnly,
  controller.createVote,
);

// -------------------------------------------------------------
// Votación → `/votes/:voteId`
// -------------------------------------------------------------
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

router.post(
  "/:voteId/responses",
  authenticateToken,
  neighborOnly,
  controller.castVote,
);

export default router;
