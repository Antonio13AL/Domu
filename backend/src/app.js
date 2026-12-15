// Aplicación Express: montaje de middlewares y rutas.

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

// Detrás de Apache: `req.ip` debe reflejar al cliente, no al proxy.
app.set("trust proxy", 1);

app.disable("x-powered-by");

// Logger fuera de `test` (inundaría la suite); nunca registra
// cuerpos ni cabeceras `Authorization`.
if (env.nodeEnv !== "test") {
  app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));
}

// Cabeceras para una API JSON-only: CSP estricta con directivas
// propias (sin subrecursos, scripts, formularios ni iframes),
// HSTS de un año solo tras TLS y COEP desactivado (exige CORS y
// no aplica a una API sin subrecursos).
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "no-referrer" },
    xContentTypeOptions: true,
    strictTransportSecurity: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
    crossOriginResourcePolicy: { policy: "same-origin" },
    crossOriginEmbedderPolicy: false,
  }),
);

app.use(createCorsPolicy());

// Solo `application/json` (sin `urlencoded`): un atacante no gasta
// CPU ni memoria; `strict` rechaza primitivas y los cuerpos
// grandes devuelven 400 desde `errorHandler`.
const JSON_PAYLOAD_LIMIT = "1mb";

app.use(express.json({ limit: JSON_PAYLOAD_LIMIT, strict: true }));

// Límite global solo bajo `/api/v1`; los endpoints de auth añaden
// encima el suyo, más estricto.
app.use("/api/v1", globalRateLimit, apiRouter);

app.use(notFound);

// Debe ir siempre el último para capturar los errores anteriores.
app.use(errorHandler);

export default app;
