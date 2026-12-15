// Rutas de incidencias
//
// | Método | Ruta                             | Rol           | Descripción                 |
// | ------ | -------------------------------- | ------------- | --------------------------- |
// | GET    | /issues/communities/:communityId | Miembro/Admin | Listado con filtros y pag.  |
// | POST   | /issues/communities/:communityId | Miembro/Admin | Crear                       |
// | GET    | /issues/:issueId                 | Miembro/Admin | Detalle                     |
// | GET    | /issues/:issueId/updates         | Miembro/Admin | Historial cronológico       |
// | POST   | /issues/:issueId/updates         | Autor/Admin   | Añadir actualización        |
// | PATCH  | /issues/:issueId                 | Autor/Admin   | Editar si está `PENDING`    |
// | PATCH  | /issues/:issueId/status          | Admin         | Cambiar estado              |
// | PATCH  | /issues/:issueId/assign          | Admin         | Asignar técnico             |
// | DELETE | /issues/:issueId                 | Admin         | Eliminar                    |

import { Router } from "express";

import { IssueController } from "../controllers/issueController.js";
import { authenticateToken, authorizeRoles } from "../middlewares/auth.js";

const router = Router();
const controller = new IssueController();

const presidentOnly = authorizeRoles(["PRESIDENT"]);

router.get(
  "/communities/:communityId",
  authenticateToken,
  controller.list,
);
router.post(
  "/communities/:communityId",
  authenticateToken,
  controller.create,
);

router.get("/:issueId", authenticateToken, controller.getById);
router.get("/:issueId/updates", authenticateToken, controller.listUpdates);
router.post("/:issueId/updates", authenticateToken, controller.createUpdate);
router.patch(
  "/:issueId/status",
  authenticateToken,
  presidentOnly,
  controller.changeStatus,
);
router.patch(
  "/:issueId/assign",
  authenticateToken,
  presidentOnly,
  controller.assign,
);
router.delete(
  "/:issueId",
  authenticateToken,
  presidentOnly,
  controller.remove,
);
router.patch("/:issueId", authenticateToken, controller.update);

export default router;
