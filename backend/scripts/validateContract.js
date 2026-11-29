// =============================================================
// Validación del contrato OpenAPI ↔ implementación.
// =============================================================
//
// Comprueba, de forma repetible y sin base de datos, que
// `docs/api/openapi.yaml` y los routers realmente montados en
// `src/app.js` describen la misma API:
//
//   1. Estructura de la especificación: versión 3.x, `info`,
//      `servers[0].url` con la base `/api/v1`, tags declarados y
//      seguridad Bearer a nivel raíz.
//   2. Cada operación: método válido, `operationId` único,
//      `summary`, respuesta 2xx y al menos una 4xx, parámetros de
//      ruta declarados (`in: path` y `required: true`) y cuerpos
//      JSON con `additionalProperties: false` (anti mass-assignment).
//   3. Referencias locales `$ref` resolubles (0 rotas).
//   4. Enumeración de las rutas Express en tiempo de ejecución
//      (se intercepta `use()` para conocer los prefijos de montaje)
//      y comparación en ambos sentidos con las operaciones del
//      contrato: ni una ruta de más ni de menos.
//
// Uso:
//   node scripts/validateContract.js [ruta-del-espec]
//   npm run contract:check
//
// Sale con código 1 si hay divergencias; con 0 en caso contrario.
// =============================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import express from "express";
import yaml from "js-yaml";

/** Raíz del paquete backend (este fichero vive en `scripts/`). */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Especificación por defecto. */
const DEFAULT_SPEC = path.join(ROOT, "docs", "api", "openapi.yaml");

/** Métodos HTTP que OpenAPI admite en un path item. */
const HTTP_METHODS = Object.freeze([
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
]);

/**
 * -----------------------------------------------------------------
 * Función: resolvePointer
 * Propósito: resolver una referencia local JSON Pointer
 * (`#/components/schemas/X`) sobre el documento parseado.
 * @param {object} document - Documento completo.
 * @param {string} ref - Referencia que empieza por `#/`.
 * @returns {unknown} Valor apuntado o `undefined` si no existe.
 * -----------------------------------------------------------------
 */
function resolvePointer(document, ref) {
  const segments = ref.slice(2).split("/").map((segment) =>
    segment.replace(/~1/g, "/").replace(/~0/g, "~"),
  );

  let current = document;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = current[segment];
  }

  return current;
}

/**
 * -----------------------------------------------------------------
 * Función: collectRefs
 * Propósito: recoger todas las referencias locales de un nodo.
 * @param {unknown} node - Nodo a recorrer.
 * @param {string[]} [acc] - Acumulador.
 * @returns {string[]} Referencias encontradas.
 * -----------------------------------------------------------------
 */
function collectRefs(node, acc = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, acc);
  } else if (node !== null && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref" && typeof value === "string") acc.push(value);
      else collectRefs(value, acc);
    }
  }

  return acc;
}

/**
 * -----------------------------------------------------------------
 * Función: deref
 * Propósito: seguir `$ref` hasta llegar al esquema real.
 * @param {object} document - Documento completo.
 * @param {unknown} schema - Esquema o referencia.
 * @returns {unknown} Esquema resuelto.
 * -----------------------------------------------------------------
 */
function deref(document, schema) {
  let current = schema;
  let guard = 0;

  while (
    current &&
    typeof current === "object" &&
    typeof current.$ref === "string" &&
    guard < 10
  ) {
    current = resolvePointer(document, current.$ref);
    guard += 1;
  }

  return current;
}

/**
 * -----------------------------------------------------------------
 * Función: validateSpec
 * Propósito: comprobar la estructura del contrato.
 * @param {object} spec - Documento OpenAPI parseado.
 * @returns {{ problems: string[], stats: object }} Fallos y cifras.
 * -----------------------------------------------------------------
 */
function validateSpec(spec) {
  const problems = [];
  const stats = { paths: 0, operations: 0, refs: 0, jsonBodies: 0, massAssignmentOk: 0 };
  const operationIds = new Set();

  if (typeof spec?.openapi !== "string" || !spec.openapi.startsWith("3.")) {
    problems.push(`Versión OpenAPI no soportada: ${String(spec?.openapi)}`);
  }
  if (!spec?.info?.title || !spec?.info?.version) {
    problems.push("Falta `info.title` o `info.version`.");
  }

  const serverUrl = spec?.servers?.[0]?.url;
  if (typeof serverUrl !== "string" || !serverUrl.endsWith("/api/v1")) {
    problems.push(`servers[0].url debe terminar en /api/v1 (recibido: ${String(serverUrl)}).`);
  }

  if (!Array.isArray(spec?.security) || spec.security.length === 0) {
    problems.push("Falta la seguridad Bearer a nivel raíz (`security`).");
  }
  if (!spec?.components?.securitySchemes?.bearerAuth) {
    problems.push("Falta `components.securitySchemes.bearerAuth`.");
  }

  const declaredTags = new Set((spec?.tags ?? []).map((tag) => tag?.name));
  if (declaredTags.size === 0) {
    problems.push("No hay `tags` declarados a nivel raíz.");
  }

  const paths = spec?.paths;
  if (!paths || typeof paths !== "object" || Object.keys(paths).length === 0) {
    problems.push("La especificación no declara ningún path.");
    return { problems, stats };
  }

  for (const [pathKey, pathItem] of Object.entries(paths)) {
    stats.paths += 1;

    if (!pathKey.startsWith("/")) {
      problems.push(`El path "${pathKey}" debe empezar por "/".`);
      continue;
    }

    const pathParams = new Map(
      (pathItem?.parameters ?? [])
        .map((parameter) => deref(spec, parameter))
        .filter((parameter) => parameter && typeof parameter.name === "string")
        .map((parameter) => [parameter.name, parameter]),
    );
    const templateParams = [...pathKey.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);

    for (const method of HTTP_METHODS) {
      const operation = pathItem?.[method];
      if (!operation) continue;

      stats.operations += 1;
      const label = `${method.toUpperCase()} ${pathKey}`;

      if (typeof operation.operationId !== "string" || operation.operationId.trim() === "") {
        problems.push(`${label}: falta operationId.`);
      } else if (operationIds.has(operation.operationId)) {
        problems.push(`${label}: operationId duplicado "${operation.operationId}".`);
      } else {
        operationIds.add(operation.operationId);
      }

      if (typeof operation.summary !== "string" || operation.summary.trim() === "") {
        problems.push(`${label}: falta summary.`);
      }

      const operationTags = Array.isArray(operation.tags) ? operation.tags : [];
      if (operationTags.length === 0) {
        problems.push(`${label}: no declara tags.`);
      } else {
        for (const tag of operationTags) {
          if (!declaredTags.has(tag)) problems.push(`${label}: tag no declarado "${tag}".`);
        }
      }

      const responses = operation.responses ?? {};
      const codes = Object.keys(responses);
      if (codes.length === 0) {
        problems.push(`${label}: sin respuestas documentadas.`);
      } else {
        if (!codes.some((code) => /^2\d\d$/.test(code))) {
          problems.push(`${label}: sin respuesta 2xx.`);
        }
        if (!codes.some((code) => /^4\d\d$/.test(code))) {
          problems.push(`${label}: sin respuesta 4xx documentada.`);
        }
      }

      // Hereda la seguridad raíz: si no la anula, debe prever el 401.
      if (operation.security === undefined && !codes.includes("401")) {
        problems.push(`${label}: hereda seguridad pero no documenta 401.`);
      }

      // Parámetros de ruta: declarados, en ruta y obligatorios.
      const operationParams = new Map(
        (operation.parameters ?? [])
          .map((parameter) => deref(spec, parameter))
          .filter((parameter) => parameter && typeof parameter.name === "string")
          .map((parameter) => [parameter.name, parameter]),
      );
      for (const name of templateParams) {
        const declared = operationParams.get(name) ?? pathParams.get(name);
        if (!declared) {
          problems.push(`${label}: el parámetro de ruta {${name}} no está declarado.`);
          continue;
        }
        if (declared.in !== "path" || declared.required !== true) {
          problems.push(`${label}: {${name}} debe declararse con in: path y required: true.`);
        }
      }

      // Cuerpos JSON: lista blanca de campos (anti mass-assignment).
      const jsonSchema = operation.requestBody?.content?.["application/json"]?.schema;
      if (jsonSchema) {
        stats.jsonBodies += 1;
        const resolved = deref(spec, jsonSchema);
        if (resolved && resolved.additionalProperties === false) {
          stats.massAssignmentOk += 1;
        } else {
          problems.push(`${label}: el esquema del cuerpo debe fijar additionalProperties: false.`);
        }
      }
    }
  }

  // Referencias locales resolubles.
  const refs = [...new Set(collectRefs(spec))];
  stats.refs = refs.length;
  for (const ref of refs) {
    if (!ref.startsWith("#/")) continue;
    if (resolvePointer(spec, ref) === undefined) problems.push(`$ref roto: ${ref}`);
  }

  return { problems, stats };
}

/**
 * -----------------------------------------------------------------
 * Función: enumerateImplementedRoutes
 * Propósito: recorrer Express en tiempo de ejecución y devolver
 * `METHOD /api/v1/...`. Se interceptan `app.use` y
 * `Router.prototype.use` para conocer los prefijos de montaje, que
 * Express 5 no conserva en las capas.
 * @returns {Promise<string[]>} Rutas normalizadas.
 * -----------------------------------------------------------------
 */
async function enumerateImplementedRoutes() {
  const mounts = [];
  const isRouter = (handler) =>
    handler &&
    (typeof handler === "object" || typeof handler === "function") &&
    typeof handler.handle === "function" &&
    Array.isArray(handler.stack);

  const originalRouterUse = express.Router.prototype.use;
  express.Router.prototype.use = function patchedRouterUse(prefix, ...rest) {
    const router = rest.find(isRouter);
    if (typeof prefix === "string" && router) {
      mounts.push({ isApp: false, prefix, router });
    }
    return originalRouterUse.call(this, prefix, ...rest);
  };

  const originalAppUse = express.application.use;
  express.application.use = function patchedAppUse(prefix, ...rest) {
    // El montaje puede intercalar middlewares
    // (`app.use("/api/v1", globalRateLimit, apiRouter)`), así que
    // el router se busca entre todos los argumentos.
    const router = rest.find(isRouter);
    if (typeof prefix === "string" && router) {
      mounts.push({ isApp: true, prefix, router });
    }
    return originalAppUse.call(this, prefix, ...rest);
  };

  try {
    // `NODE_ENV=test` evita el logger morgan al importar la app.
    process.env.NODE_ENV ??= "test";
    await import(pathToFileURL(path.join(ROOT, "src", "app.js")).href);
  } finally {
    express.Router.prototype.use = originalRouterUse;
    express.application.use = originalAppUse;
  }

  const appMounts = mounts.filter((mount) => mount.isApp);
  if (appMounts.length !== 1) {
    throw new Error(
      `Se esperaba un único montaje de la API en la app y se han capturado ${appMounts.length}.`,
    );
  }

  const basePath = appMounts[0].prefix;
  const routes = [];
  const visited = new Set();

  const walk = (router, prefix) => {
    if (visited.has(router)) return;
    visited.add(router);

    for (const layer of router.stack) {
      if (layer.route) {
        const methods = Object.keys(layer.route.methods).filter(
          (method) => layer.route.methods[method],
        );
        for (const method of methods) {
          routes.push(`${method.toUpperCase()} ${normalizePath(prefix + layer.route.path)}`);
        }
      } else if (isRouter(layer.handle)) {
        const mountPath = typeof layer.path === "string" ? layer.path : "";
        walk(layer.handle, prefix + mountPath);
      }
    }
  };

  for (const mount of mounts.filter((item) => !item.isApp)) {
    walk(mount.router, basePath + mount.prefix);
  }

  return [...new Set(routes)].sort();
}

/**
 * -----------------------------------------------------------------
 * Función: normalizePath
 * Propósito: camino canónico: sin barras duplicadas y sin barra
 * final (salvo la raíz).
 * @param {string} value - Camino crudo.
 * @returns {string} Camino normalizado.
 * -----------------------------------------------------------------
 */
function normalizePath(value) {
  const collapsed = value.replace(/\/{2,}/g, "/");
  if (collapsed.length > 1 && collapsed.endsWith("/")) return collapsed.slice(0, -1);
  return collapsed || "/";
}

/**
 * -----------------------------------------------------------------
 * Función: listSpecOperations
 * Propósito: convertir las operaciones del contrato en la misma
 * forma canónica que las rutas Express (`METHOD /api/v1/...`).
 * @param {object} spec - Documento OpenAPI.
 * @param {string} basePath - Prefijo del servidor (`/api/v1`).
 * @returns {string[]} Operaciones normalizadas.
 * -----------------------------------------------------------------
 */
function listSpecOperations(spec, basePath) {
  const operations = [];

  for (const [pathKey, pathItem] of Object.entries(spec.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      if (!pathItem?.[method]) continue;

      const expressStyle = pathKey.replace(/\{([^}]+)\}/g, ":$1");
      operations.push(
        `${method.toUpperCase()} ${normalizePath(basePath + expressStyle)}`,
      );
    }
  }

  return [...new Set(operations)].sort();
}

/**
 * -----------------------------------------------------------------
 * Función: main
 * Propósito: orquestar la validación y emitir el informe.
 * @returns {Promise<number>} Código de salida.
 * -----------------------------------------------------------------
 */
async function main() {
  const specPath = path.resolve(process.argv[2] ?? DEFAULT_SPEC);
  const problems = [];

  // ---------------------------------------------------------- 1. Spec
  let spec;
  try {
    spec = yaml.load(fs.readFileSync(specPath, "utf8"));
  } catch (error) {
    console.error(`✖ No se pudo leer la especificación: ${error.message}`);
    return 1;
  }

  const { problems: specProblems, stats } = validateSpec(spec);
  problems.push(...specProblems);

  const serverUrl = spec?.servers?.[0]?.url ?? "";
  const basePath = serverUrl.replace(/https?:\/\/[^/]+/, "").replace(/\/$/, "") || "/api/v1";

  // ------------------------------------------------- 2. Implementación
  let implemented;
  try {
    implemented = await enumerateImplementedRoutes();
  } catch (error) {
    console.error(`✖ No se pudieron enumerar las rutas Express: ${error.message}`);
    return 1;
  }

  const documented = listSpecOperations(spec, basePath);

  const implementedSet = new Set(implemented);
  const documentedSet = new Set(documented);

  const missingInSpec = implemented.filter((route) => !documentedSet.has(route));
  const extraInSpec = documented.filter((route) => !implementedSet.has(route));

  for (const route of missingInSpec) problems.push(`Ruta implementada sin documentar: ${route}`);
  for (const route of extraInSpec) problems.push(`Operación documentada sin ruta: ${route}`);

  // ------------------------------------------------------------ Informe
  console.log("Validación de contrato OpenAPI ↔ implementación");
  console.log(`  Especificación: ${path.relative(ROOT, specPath)}`);
  console.log(`  Base del servidor: ${basePath}`);
  console.log("");
  console.log("  ESPECIFICACIÓN");
  console.log(`    paths ................ ${stats.paths}`);
  console.log(`    operaciones .......... ${stats.operations}`);
  console.log(`    operationId únicos ... ${new Set(collectOperationIds(spec)).size}`);
  console.log(`    $ref locales ......... ${stats.refs} (rotos: ${problems.filter((p) => p.startsWith("$ref roto")).length})`);
  console.log(`    cuerpos JSON ......... ${stats.jsonBodies} (con additionalProperties: false: ${stats.massAssignmentOk})`);
  console.log("");
  console.log("  IMPLEMENTACIÓN");
  console.log(`    rutas Express ........ ${implemented.length}`);
  console.log("");
  console.log("  DIFERENCIAS");
  console.log(`    sin documentar ....... ${missingInSpec.length}`);
  console.log(`    sin implementar ...... ${extraInSpec.length}`);
  console.log("");

  if (problems.length === 0) {
    console.log(`✔ Contrato coherente: ${implemented.length} rutas = ${documented.length} operaciones.`);
    return 0;
  }

  console.log(`✖ ${problems.length} problema(s):`);
  for (const problem of problems) console.log(`   - ${problem}`);
  return 1;
}

/**
 * -----------------------------------------------------------------
 * Función: collectOperationIds
 * Propósito: listar los `operationId` de la especificación (para el
 * informe).
 * @param {object} spec - Documento OpenAPI.
 * @returns {string[]} Identificadores.
 * -----------------------------------------------------------------
 */
function collectOperationIds(spec) {
  const ids = [];
  for (const pathItem of Object.values(spec?.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const id = pathItem?.[method]?.operationId;
      if (typeof id === "string") ids.push(id);
    }
  }
  return ids;
}

process.exitCode = await main();
