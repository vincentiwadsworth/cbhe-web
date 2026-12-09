/**
 * emitir-planilla — Supabase Edge Function (Deno)
 *
 * Emite por lote las filas de una hoja: pide el código a la base, inserta cada fila con la clave secreta y devuelve el resultado de todas.
 * La llama el navegador sin usuario autenticado, así que solo escribe en las dos tablas de TABLAS y rechaza las columnas que completa el sistema.
 *
 * GET  { "tablas": { "capacitacion": "capacitacion_test", "sello": "sello_test" } }
 * POST { "tabla": "capacitacion", "filas": [ { "cursante_nombre": "…" } ] }
 * 200  { "tabla": "capacitacion", "resultados": [
 *          { "fila": 1, "id": "…", "codigo": "CBHE-C-…" },
 *          { "fila": 2, "error": "…", "detalle": "…" } ] }
 *
 * Deploy:  supabase_deploy_edge_function (MCP de Supabase), sin verificar JWT.
 * Secrets: TABLA_CAPACITACION, TABLA_SELLO (por defecto, las tablas reales)
 */

const COLUMNAS_DEL_SISTEMA = ["id", "codigo", "created_at", "qr_url"];

const ORIGENES_PERMITIDOS = [
  "https://vincentiwadsworth.github.io",
  "https://cbhe.org.bo",
  "https://www.cbhe.org.bo",
  "null",
];

const MAX_FILAS = 500;
const MAX_CUERPO = 1_000_000;
const MAXIMO_RESPUESTA_ERROR = 500;
const TIEMPO_MAXIMO_MS = 15_000;

interface Tabla {
  /** Nombre con el que la hoja se refiere a la tabla. */
  nombre: string;
  /** Tabla física según el entorno. */
  fisica: string;
  /** Función de la base que genera el código. */
  funcionCodigo: string;
}

type Resultado =
  | { fila: number; id: string; codigo: string }
  | { fila: number; error: string; detalle?: string };

function tablas(): Tabla[] {
  return [
    {
      nombre: "capacitacion",
      fisica: (Deno.env.get("TABLA_CAPACITACION") ?? "").trim() || "capacitacion",
      funcionCodigo: "generate_capacitacion_code",
    },
    {
      nombre: "sello",
      fisica: (Deno.env.get("TABLA_SELLO") ?? "").trim() || "sello",
      funcionCodigo: "generate_sello_code",
    },
  ];
}

/** Nombre lógico → tabla física, para que el cliente lea las mismas filas que la función escribe. */
function mapaDeTablas(): Record<string, string> {
  return Object.fromEntries(tablas().map((tabla) => [tabla.nombre, tabla.fisica]));
}

function resolverTabla(nombre: string): Tabla | null {
  const buscado = nombre.trim();
  return tablas().find((tabla) => tabla.nombre === buscado) ?? null;
}

/** Cabeceras CORS; solo refleja el origen si está en la lista permitida. */
function cabecerasCors(req: Request): Record<string, string> {
  const origen = req.headers.get("origin") ?? "";
  const cabeceras: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
    "Vary": "Origin",
  };
  if (ORIGENES_PERMITIDOS.includes(origen)) {
    cabeceras["Access-Control-Allow-Origin"] = origen;
  }
  return cabeceras;
}

function respuestaJson(
  cuerpo: unknown,
  estado: number,
  cors: Record<string, string>,
): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function cabecerasPostgrest(claveServicio: string): Record<string, string> {
  return {
    apikey: claveServicio,
    Authorization: "Bearer " + claveServicio,
    "Content-Type": "application/json",
  };
}

/** Quita los valores vacíos: un null explícito pisa los valores por defecto de la tabla. */
function limpiarFila(fila: Record<string, unknown>): Record<string, unknown> {
  const limpia: Record<string, unknown> = {};
  for (const [columna, valor] of Object.entries(fila)) {
    if (valor === null || valor === undefined) continue;
    if (typeof valor === "string" && valor.trim() === "") continue;
    limpia[columna] = valor;
  }
  return limpia;
}

function errorDePostgrest(texto: string): { error: string; detalle?: string } {
  try {
    const cuerpo = JSON.parse(texto) as { message?: string; details?: string };
    if (typeof cuerpo.message === "string" && cuerpo.message !== "") {
      const detalle =
        typeof cuerpo.details === "string" && cuerpo.details !== "" ? cuerpo.details : undefined;
      return { error: cuerpo.message, ...(detalle ? { detalle } : {}) };
    }
  } catch {
    // PostgREST devolvió texto plano.
  }
  return { error: texto.slice(0, MAXIMO_RESPUESTA_ERROR) || "PostgREST no devolvió detalle." };
}

async function generarCodigo(base: string, claveServicio: string, funcion: string): Promise<string> {
  const respuesta = await fetch(base + "/rest/v1/rpc/" + funcion, {
    method: "POST",
    headers: cabecerasPostgrest(claveServicio),
    body: "{}",
    signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
  });
  const texto = await respuesta.text();
  if (!respuesta.ok) {
    const motivo = errorDePostgrest(texto);
    throw new Error("No se pudo generar el código: " + (motivo.detalle ?? motivo.error));
  }
  const codigo = JSON.parse(texto);
  if (typeof codigo !== "string" || codigo === "") {
    throw new Error("La base no devolvió un código.");
  }
  return codigo;
}

async function emitirFila(
  base: string,
  claveServicio: string,
  tabla: Tabla,
  numero: number,
  fila: Record<string, unknown>,
): Promise<Resultado> {
  const datos = limpiarFila(fila);
  if (Object.keys(datos).length === 0) {
    return { fila: numero, error: "Fila sin datos." };
  }
  try {
    const codigo = await generarCodigo(base, claveServicio, tabla.funcionCodigo);
    const respuesta = await fetch(base + "/rest/v1/" + tabla.fisica, {
      method: "POST",
      headers: { ...cabecerasPostgrest(claveServicio), Prefer: "return=representation" },
      body: JSON.stringify({ ...datos, codigo }),
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    const texto = await respuesta.text();
    if (!respuesta.ok) {
      return { fila: numero, ...errorDePostgrest(texto) };
    }
    const insertada = JSON.parse(texto);
    const registro = Array.isArray(insertada) ? insertada[0] : insertada;
    if (typeof registro?.id !== "string" || typeof registro?.codigo !== "string") {
      return { fila: numero, error: "La base no devolvió la fila insertada." };
    }
    return { fila: numero, id: registro.id, codigo: registro.codigo };
  } catch (error) {
    return { fila: numero, error: error instanceof Error ? error.message : String(error) };
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  const cors = cabecerasCors(req);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (req.method === "GET") {
    return respuestaJson({ tablas: mapaDeTablas() }, 200, cors);
  }
  if (req.method !== "POST") {
    return respuestaJson({ error: "Método no permitido." }, 405, cors);
  }

  const texto = await req.text();
  if (texto.length > MAX_CUERPO) {
    return respuestaJson({ error: "El cuerpo supera el máximo permitido." }, 413, cors);
  }

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return respuestaJson({ error: "El cuerpo no es JSON." }, 400, cors);
  }
  if (typeof cuerpo !== "object" || cuerpo === null || Array.isArray(cuerpo)) {
    return respuestaJson({ error: "Se espera un objeto con 'tabla' y 'filas'." }, 400, cors);
  }

  const { tabla: nombreTabla, filas } = cuerpo as { tabla?: unknown; filas?: unknown };
  if (typeof nombreTabla !== "string" || nombreTabla.trim() === "") {
    return respuestaJson({ error: "Falta 'tabla'." }, 400, cors);
  }
  const tabla = resolverTabla(nombreTabla);
  if (!tabla) {
    const permitidas = tablas().map((t) => t.nombre).join(", ");
    return respuestaJson(
      { error: `Tabla no permitida: "${nombreTabla}". Permitidas: ${permitidas}.` },
      400,
      cors,
    );
  }
  if (!Array.isArray(filas)) {
    return respuestaJson({ error: "Falta el arreglo 'filas'." }, 400, cors);
  }
  if (filas.length > MAX_FILAS) {
    return respuestaJson({ error: `Máximo ${MAX_FILAS} filas por pedido.` }, 400, cors);
  }
  const malFormada = filas.findIndex(
    (fila) => typeof fila !== "object" || fila === null || Array.isArray(fila),
  );
  if (malFormada !== -1) {
    return respuestaJson({ error: `La fila ${malFormada + 1} no es un objeto.` }, 400, cors);
  }

  const prohibidas: string[] = [];
  filas.forEach((fila, indice) => {
    for (const columna of COLUMNAS_DEL_SISTEMA) {
      if (Object.hasOwn(fila as Record<string, unknown>, columna)) {
        prohibidas.push(`fila ${indice + 1}: ${columna}`);
      }
    }
  });
  if (prohibidas.length > 0) {
    return respuestaJson(
      { error: "El cuerpo no acepta columnas del sistema: " + prohibidas.join(", ") + "." },
      400,
      cors,
    );
  }

  const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  const claveServicio = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (base === "" || claveServicio === "") {
    return respuestaJson(
      { error: "Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el entorno." },
      500,
      cors,
    );
  }

  const resultados: Resultado[] = [];
  for (const [indice, fila] of filas.entries()) {
    resultados.push(
      await emitirFila(base, claveServicio, tabla, indice + 1, fila as Record<string, unknown>),
    );
  }

  return respuestaJson({ tabla: tabla.nombre, resultados }, 200, cors);
});
