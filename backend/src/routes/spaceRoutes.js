// =============================================================
// Rutas de espacios comunes (catálogo de reservas)
// =============================================================
//
// Se monta en `/spaces` (el prefijo lo aporta `index.js`), así
// que en el código solo se declaran rutas relativas a ese prefijo.
// La tabla siguiente muestra la ruta pública completa, que es la
// que recibe el cliente:
//
// | Método | Ruta                                  | Rol       | Descripción             |
// | ------ | ------------------------------------- | --------- | ----------------------- |
// | GET    | /spaces/:communityId                  | Miembro   | Catálogo paginado       |
// | POST   | /spaces/:communityId                  | President | Crear espacio           |
// | GET    | /spaces/:communityId/:spaceId         | Miembro   | Detalle de un espacio   |
// | PATCH  | /spaces/:communityId/:spaceId         | President | Editar espacio          |
// | DELETE | /spaces/:communityId/:spaceId         | President | Eliminar espacio        |
//
// "President" = rol `PRESIDENT` vía `authorizeRoles`; la membresía
// de ESA comunidad y la pertenencia del espacio a ella se
// comprueban en el servicio (un presidente de otra comunidad
// recibe 403; un espacio ajeno a la comunidad de la ruta, 404).
// La validación de datos y las reglas de negocio viven en el
// servicio, nunca aquí.
// =============================================================

import { Router } from "express";

import { SpaceController } from "../controllers/spaceController.js";
import { authenticateToken, authorizeRoles } from "../middlewares/auth.js";

const router = Router();
const controller = new SpaceController();

// `authorizeRoles` valida su configuración en construcción y solo
// admite roles existentes del enum `Role`.
const presidentOnly = authorizeRoles(["PRESIDENT"]);

// Rutas de la comunidad (un segmento): listado y alta.
router.get("/:communityId", authenticateToken, controller.list);
router.post("/:communityId", authenticateToken, presidentOnly, controller.create);

// Rutas de un espacio concreto: detalle, edición y borrado.
router.get("/:communityId/:spaceId", authenticateToken, controller.getById);
router.patch(
  "/:communityId/:spaceId",
  authenticateToken,
  presidentOnly,
  controller.update,
);
router.delete(
  "/:communityId/:spaceId",
  authenticateToken,
  presidentOnly,
  controller.remove,
);

export default router;
