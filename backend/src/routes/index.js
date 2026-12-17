// Router raíz de la API — prefijo `/api/v1`.
//
// | Módulo       | Prefijo       | Fichero            |
// | ------------ | ------------- | ------------------ |
// | auth         | /auth         | authRoutes.js      |
// | users        | /users        | userRoutes.js      |
// | communities  | /communities  | communityRoutes.js |
// | spaces       | /spaces       | spaceRoutes.js     |
// | issues       | /issues       | issueRoutes.js     |
// | meetings     | /meetings     | meetingRoutes.js   |
// | votes        | /votes        | voteRoutes.js      |
// | bookings     | /bookings     | bookingRoutes.js   |
// | health       | /health       | healthRoutes.js    |
// | dashboard    | /             | dashboardRoutes.js |

import { Router } from "express";

import authRoutes from "./authRoutes.js";
import userRoutes from "./userRoutes.js";
import communityRoutes from "./communityRoutes.js";
import spaceRoutes from "./spaceRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import bookingRoutes from "./bookingRoutes.js";
import issueRoutes from "./issueRoutes.js";
import meetingRoutes from "./meetingRoutes.js";
import voteRoutes from "./voteRoutes.js";
import healthRoutes from "./healthRoutes.js";

const router = Router();

// Autenticación: registro, login, perfil y contraseña.
router.use("/auth", authRoutes);

// Usuarios.
router.use("/users", userRoutes);

// Comunidades, miembros e invitaciones.
router.use("/communities", communityRoutes);

// Espacios comunes.
router.use("/spaces", spaceRoutes);

// Incidencias
router.use("/issues", issueRoutes);

// Reuniones y asistencia
router.use("/meetings", meetingRoutes);

// Votaciones
router.use("/votes", voteRoutes);

// Reservas
router.use("/bookings", bookingRoutes);

// Salud: liveness y readiness (públicas).
router.use("/health", healthRoutes);

// Panel
router.use("/", dashboardRoutes);

export default router;
