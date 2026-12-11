// =============================================================
// Router raíz de la API — prefijo `/api/v1`.
// =============================================================
//
// Es el único punto de montaje de la API y el único lugar donde
// se declaran los prefijos de ruta: `/auth`, `/users`,
// `/communities`, `/issues`, `/meetings`, `/votes` y `/bookings`.
// Cada router de dominio declara solo rutas relativas a su
// prefijo, de modo que la convención de rutas vive aquí y no en los
// ficheros de dominio.
//
// Solo `dashboardRoutes` se monta en la raíz (`/`), porque el panel
// es un único endpoint sin subrecurso que le preceda
// (`/dashboard/summary`).
//
// Las rutas que no existen caen en el middleware `notFound` y
// responden `404 NOT_FOUND` con el formato estándar.
// =============================================================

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
