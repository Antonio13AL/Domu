// =============================================================
// Aplicación Express: montaje de middlewares y rutas.
// =============================================================
//
//   1. `trust proxy` — detrás de Apache, para que `req.ip` y el
//      rate limit futuro vean la IP real.
//   2. `morgan` — logger de peticiones (formato según `NODE_ENV`).
//   3. `helmet` — cabeceras de seguridad con CSP estricto para
//      API (`default-src 'none'`, `frame-ancestors 'none'`).
//   4. CORS con allowlist desde `CORS_ORIGIN`.
//   5. `express.json({ limit: "1mb" })` — cuerpo JSON limitado y
//      solo `application/json` (sin `urlencoded`).
//   6. Router de la API en `/api/v1`.
//   7. `notFound` — 404 con formato estándar.
//   8. `errorHandler` — errores → `{ status, error }` y mapeo de
//      MySQL (`ER_DUP_ENTRY`, `ER_ROW_IS_REFERENCED`, …).
//
// El entorno ya está validado cuando `server.js` importa este
// módulo, por lo que `loadEnv()` aquí no puede fallar.
// =============================================================

import express from "express";
import helmet from "helmet";
import morgan from "morgan";

import { loadEnv } from "./config/env.js";
import { createCorsPolicy } from "./middlewares/cors.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { notFound } from "./middlewares/notFound.js";
import { globalRateLimit } from "./middlewares/rateLimit.js";
import apiRouter from "./routes/index.js";

const env = loadEnv();

const app = express();

// Detrás de Apache: confía en el primer proxy inverso para
// que `req.ip` refleje el cliente real y no la IP del proxy.
app.set("trust proxy", 1);

// `x-powered-by` revela el framework; `helmet` ya lo desactiva, pero
// se apaga además a nivel de aplicación por si se retira `helmet`.
app.disable("x-powered-by");

// 1. Logger: `dev` en desarrollo (coloreado, conciso), `combined` en
//    producción. Nunca registra cuerpos ni cabeceras `Authorization`.
//    En `test` no se registra: inundaría la salida de la suite de integración.
if (env.nodeEnv !== "test") {
  app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));
}

// 2. Cabeceras de seguridad. Configuración explícita: los valores
//    por defecto de `helmet` están pensados para servir HTML, y
//    esta API solo devuelve JSON.
//      · CSP `default-src 'none'`: no se permite ningún
//        subrecurso; `frame-ancestors 'none'` + `frameguard: deny`
//        impiden incrustar la API en un iframe (clickjacking).
//      · `base-uri`, `form-action` y `object-src` en `'none'`: no
//        hay documentos que reescribir ni formularios que enviar.
//      · `referrer-policy: no-referrer` y `x-content-type-options:
//        nosniff` (anti sniffing de MIME).
//      · HSTS con un año y `includeSubDomains`: solo tiene efecto
//        tras TLS (Apache en producción), en local se ignora.
//      · `x-xss-protection: 0` desactiva el filtro heredado, que
//        introduce fallos en los navegadores antiguos.
//      · `x-powered-by` se desactiva además a nivel de app.
app.use(
  helmet({
    contentSecurityPolicy: {
      // Directivas propias sin fusionar con las por defecto de
      // `helmet` (que están pensadas para servir HTML con scripts,
      // fuentes e imágenes): la API solo emite JSON.
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        // Sin `upgrade-insecure-requests`: en desarrollo no hay
        // TLS y la directiva solo aporta detrás de HTTPS.
        upgradeInsecureRequests: null,
      },
    },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "no-referrer" },
    xContentTypeOptions: true,
    strictTransportSecurity: {
      maxAge: 31536000, // 1 año (≥ 180 días, recomendación OWASP).
      includeSubDomains: true,
    },
    // El frontend consume la API a través del proxy de Apache/Vite
    // (mismo origen) y no se incrustan recursos de terceros.
    crossOriginResourcePolicy: { policy: "same-origin" },
    // COEP obligaría a cargar todos los recursos con CORS: no
    // aplica a una API sin subrecursos.
    crossOriginEmbedderPolicy: false,
  }),
);

// 3. CORS: solo orígenes de la allowlist.
app.use(createCorsPolicy());

// 4. Solo se analiza `application/json`: NO se habilita
//    `express.urlencoded`, de modo que un formulario enviado por
//    un atacante no consume CPU ni memoria. `strict: true` rechaza
//    primitivas (cadenas/números) además de objetos malformados.
//    Un cuerpo mayor responde 400 VALIDATION_ERROR desde
//    `errorHandler`.
const JSON_PAYLOAD_LIMIT = "1mb";

app.use(express.json({ limit: JSON_PAYLOAD_LIMIT, strict: true }));

// 5. Límite global de peticiones por IP + API versionada.
//    El limitador se monta junto al router para que solo afecte a
//    `/api/v1`: las peticiones fuera de la API no consumen
//    presupuesto, y los endpoints de autenticación añaden encima el
//    suyo, más estricto (`AUTH_RATE_LIMIT_MAX`).
app.use("/api/v1", globalRateLimit, apiRouter);

// 6. Ruta no encontrada.
app.use(notFound);

// 7. Manejador global de errores (siempre el último).
app.use(errorHandler);

export default app;
