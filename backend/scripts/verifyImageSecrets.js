// =============================================================
// Verificación: ni secretos ni `.env` en la imagen backend.
// =============================================================
//
// Uso:
//   npm run secrets:check                                  # contexto real
//   node scripts/verifyImageSecrets.js [ruta-al-contexto]  # contexto alternativo
//
// Qué comprueba, sin necesidad de Docker:
//   1. `.dockerignore` excluye `.env` en la raíz Y en cualquier
//      subdirectorio (`**/.env`), además de `node_modules` y el
//      resto de artefactos.
//   2. Las rutas que el `Dockerfile` copia a la etapa `runtime`
//      están en la lista permitida (nada entra "de rebote").
//   3. Reconstruye el contenido de la imagen (los mismos ficheros
//      que los `COPY`) y comprueba que:
//        · no hay ningún fichero `.env` ni variantes;
//        · ningún contenido contiene material secreto (claves PEM,
//          tokens de GitHub/AWS y asignaciones reales de
//          `JWT_SECRET`/`DB_PASSWORD`, distintas de las plantillas).
//
// Sale con código 1 si algo falla: pensado para CI.
// =============================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTEXT = process.argv[2] ? path.resolve(process.argv[2]) : ROOT;

const problems = [];
function fail(message) {
  problems.push(message);
  console.log(`FAIL ${message}`);
}
function ok(message) {
  console.log(`OK   ${message}`);
}

// ---------------------------------------------------------------
// 1. `.dockerignore`
// ---------------------------------------------------------------
const dockerignorePath = path.join(CONTEXT, ".dockerignore");
const ignorePatterns = fs.existsSync(dockerignorePath)
  ? fs
      .readFileSync(dockerignorePath, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
  : [];

if (ignorePatterns.length === 0) {
  fail("falta .dockerignore en el contexto");
} else {
  for (const required of ["**/.env", "**/.env.*", "node_modules", ".git", "coverage"]) {
    if (ignorePatterns.includes(required)) ok(`.dockerignore incluye ${required}`);
    else fail(`.dockerignore no incluye ${required}`);
  }
}

// ---------------------------------------------------------------
// 2. Copias de la etapa `runtime` (lista permitida)
// ---------------------------------------------------------------
const dockerfilePath = path.join(CONTEXT, "Dockerfile");
if (!fs.existsSync(dockerfilePath)) {
  fail("falta Dockerfile en el contexto");
  console.log(`\n${problems.length} problema(s)`);
  process.exit(1);
}

const dockerfile = fs.readFileSync(dockerfilePath, "utf8");
const runtime = dockerfile.slice(dockerfile.lastIndexOf("\nFROM ") + 1);

/** Orígenes que la imagen publicada puede recibir de cada etapa.
 *
 * Es una **lista blanca cerrada**: si se añadiera un `COPY` de
 * `database/` (migraciones y seed) o del entrypoint, la comprobación
 * fallaría. La imagen publicada lleva únicamente la aplicación. */
const ALLOWED_FROM = {
  builder: new Set(["server.js", "src"]),
  "prod-deps": new Set(["node_modules"]),
};
/** Orígenes que se copian directamente del contexto. */
const ALLOWED_LOCAL = new Set(["package.json", "package-lock.json"]);

for (const match of runtime.matchAll(/^COPY((?:\s+--[^\s]+)*)\s+(.+)$/gm)) {
  const args = match[1];
  const tokens = match[2].trim().split(/\s+/);
  const destination = tokens[tokens.length - 1];
  const sources = tokens.slice(0, -1).filter((token) => !token.startsWith("-"));
  const fromMatch = /--from=(\S+)/.exec(args);

  if (destination.includes("..")) {
    fail(`el destino del COPY escapa de /app: ${destination}`);
    continue;
  }

  if (fromMatch) {
    const stage = fromMatch[1];
    const allowed = ALLOWED_FROM[stage];
    if (!allowed) {
      fail(`COPY desde una etapa no prevista: --from=${stage}`);
      continue;
    }
    for (const source of sources) {
      const relative = source.replace(/^\/app\//, "");
      if (allowed.has(relative)) ok(`COPY --from=${stage} permitido: ${relative}`);
      else fail(`COPY --from=${stage} no permitido: ${source}`);
    }
  } else {
    for (const source of sources) {
      if (ALLOWED_LOCAL.has(source)) ok(`COPY del contexto permitido: ${source}`);
      else fail(`COPY del contexto no permitido en runtime: ${source}`);
    }
  }
}

// ---------------------------------------------------------------
// 3. Contenido simulado de la imagen
// ---------------------------------------------------------------

/** ¿Está esta ruta relativa excluida del contexto? (semántica `**`) */
function isIgnored(relativePath) {
  const normalized = relativePath.split(path.sep).join("/");
  return ignorePatterns.some((pattern) => {
    if (pattern.startsWith("**/")) {
      const tail = pattern.slice(3);
      if (tail.includes("*")) {
        return new RegExp(`^${tail.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`)
          .test(normalized.split("/").pop() ?? "");
      }
      return normalized === tail || normalized.endsWith(`/${tail}`);
    }
    if (pattern.includes("/")) return normalized === pattern || normalized.startsWith(`${pattern}/`);
    if (pattern.startsWith("*.")) {
      return normalized === pattern.slice(2) || normalized.endsWith(pattern.slice(1));
    }
    // Sin barra: solo en la raíz (semántica de Docker).
    return normalized === pattern;
  });
}

/** Lista de ficheros que llegarían a la imagen (los `COPY` del runtime). */
function listRuntimeFiles() {
  // Ficheros que forman parte de la imagen publicada (mismos que los
  // `COPY` de la etapa `runtime`): sin `database/` ni
  // `docker-entrypoint.sh`, que ya no se copian.
  const roots = ["server.js", "package.json", "package-lock.json", "src"];
  const files = [];

  const walk = (relative) => {
    if (isIgnored(relative)) return;
    const absolute = path.join(CONTEXT, relative);
    const stat = fs.statSync(absolute);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(absolute).sort()) {
        // Residuos AppleDouble de macOS (`._*`): sin contenido
        // útil y a veces inaccesibles (EPERM al hacer `stat`).
        if (entry.startsWith("._")) continue;
        walk(path.posix.join(relative, entry));
      }
    } else {
      files.push(relative);
    }
  };

  for (const root of roots) {
    if (fs.existsSync(path.join(CONTEXT, root))) walk(root);
  }
  return files;
}

const files = listRuntimeFiles();
ok(`ficheros simulados en la imagen: ${files.length}`);

// 3a. Ningún `.env`.
const envFiles = files.filter((file) => /(^|\/)\.env(\.|$)/.test(file));
if (envFiles.length === 0) ok("ningún fichero `.env` en la imagen");
else fail(`ficheros .env presentes en la imagen: ${envFiles.join(", ")}`);

// 3b. Nada de material secreto.
const SECRET_CHECKS = [
  ["clave privada PEM", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["token de GitHub", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["clave AWS", /\bAKIA[0-9A-Z]{16}\b/],
  ["JWT_SECRET con valor real", /\bJWT_SECRET\s*[=:]\s*["']?(?!cambiar)(?!<TU_)[^\s"'`,;]{32,}/],
  ["DB_PASSWORD con valor real", /\bDB_PASSWORD\s*[=:]\s*["']?(?!cambiar)(?!<TU_)[^\s"'`,;]{6,}/],
];

let secretos = 0;
for (const file of files) {
  const content = fs.readFileSync(path.join(CONTEXT, file), "utf8");
  for (const [name, pattern] of SECRET_CHECKS) {
    if (pattern.test(content)) {
      secretos += 1;
      fail(`posible secreto (${name}) en ${file}`);
    }
  }
}
if (secretos === 0) ok(`contenido limpio en los ${files.length} ficheros (5 patrones de secreto)`);

// ---------------------------------------------------------------
console.log("");
if (problems.length === 0) {
  console.log(`✔ La imagen no contiene secretos ni ficheros .env (${files.length} ficheros revisados).`);
  process.exit(0);
}
console.log(`✖ ${problems.length} problema(s):`);
for (const problem of problems) console.log(`   - ${problem}`);
process.exit(1);
