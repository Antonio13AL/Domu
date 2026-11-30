// =============================================================
// Rutas del panel (dashboard)
// =============================================================
//
// Se monta en la raíz del prefijo `/api/v1`
//
// | Método | Ruta                 | Rol     | Descripción       |
// | ------ | -------------------- | ------- | ----------------- |
// | GET    | /dashboard/summary   | Miembro | KPIs según el rol |
//
// La ruta se declara absoluta, igual que reservas, incidencias,
// reuniones y votaciones, porque este router cuelga de la raíz de
// `/api/v1`.
//
// «Miembro» = pertenencia activa a la comunidad; quien no tiene
// comunidad recibe 403 genérico sin revelar siquiera su existencia.
// Aquí solo se autentica el token y no se exige rol: son los dos
// roles existentes y cada uno recibe su propio bloque de KPIs. Sin
// lógica de negocio en la capa de ruta.
// =============================================================

import { Router } from "express";

import { DashboardController } from "../controllers/dashboardController.js";
import { authenticateToken } from "../middlewares/auth.js";

const router = Router();
const controller = new DashboardController();

router.get("/dashboard/summary", authenticateToken, controller.getSummary);

export default router;
