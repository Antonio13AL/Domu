// =============================================================
// Rutas de incidencias
// =============================================================
//
// Se monta en `/issues` (el prefijo lo aporta `index.js`), así que
// en el código solo se declaran rutas relativas a ese prefijo.
// La tabla siguiente muestra la ruta pública completa, que es la
// que recibe el cliente.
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
//
// "Admin" = `PRESIDENT`. La membresía de la comunidad y el
// ownership (autor/`PENDING`) se comprueban en el servicio; aquí
// solo se autentican y se autorizan roles. La validación de datos y
// las reglas de negocio viven en el servicio, nunca aquí.
// =============================================================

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
