// Insumos de la prueba: credenciales del .env, libros de fixture y REST con la clave de servicio.
import { readFileSync } from "node:fs";
import { resolve, join } from "node:path";

export const REPO = resolve(import.meta.dirname, "..", "..");
export const HERRAMIENTA = join(REPO, "herramientas", "cargador-planilla.html");

// El .env del worktree trae la URL, la clave publishable y la clave de servicio.
export function leerEnv() {
  const env = {};
  for (const linea of readFileSync(join(REPO, ".env"), "utf8").split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith("#")) continue;
    const corte = limpia.indexOf("=");
    if (corte === -1) continue;
    env[limpia.slice(0, corte).trim()] = limpia.slice(corte + 1).trim();
  }
  return env;
}

export function verificarEnv(env) {
  const faltantes = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"].filter((clave) => !env[clave]);
  if (faltantes.length > 0) throw new Error("Faltan en .env: " + faltantes.join(", "));
}

// SheetJS se toma del propio HTML: los libros de prueba se arman con la misma versión que lee la herramienta.
export function cargarSheetJS() {
  const html = readFileSync(HERRAMIENTA, "utf8");
  const bloques = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((bloque) => bloque[1]);
  const bundle = bloques.find((bloque) => bloque.includes("xlsx.js (C) 2013-present SheetJS"));
  if (!bundle) throw new Error("El HTML no embebe SheetJS.");
  const modulo = { exports: {} };
  new Function("module", "exports", bundle)(modulo, modulo.exports);
  return modulo.exports;
}

const MS_DIA = 24 * 60 * 60 * 1000;

export function serialDesdeFecha(fecha) {
  const base = Date.UTC(1899, 11, 30);
  return Math.round((Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) - base) / MS_DIA);
}

// filas: { hoja: [encabezado, ...filas] }; el orden de las hojas se respeta.
export function armarLibro(hojas) {
  const XLSX = cargarSheetJS();
  const libro = XLSX.utils.book_new();
  for (const [nombre, filas] of Object.entries(hojas)) {
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), nombre);
  }
  return XLSX.write(libro, { type: "buffer", bookType: "xlsx" });
}

export function crearAdmin(env) {
  const base = env.VITE_SUPABASE_URL.replace(/\/$/, "");
  const clave = env.SUPABASE_SECRET_KEY;
  const cabeceras = { apikey: clave, Authorization: "Bearer " + clave, "Content-Type": "application/json" };

  async function pedir(ruta, opciones = {}) {
    const respuesta = await fetch(base + ruta, { ...opciones, headers: { ...cabeceras, ...(opciones.headers ?? {}) } });
    const texto = await respuesta.text();
    if (!respuesta.ok) throw new Error("HTTP " + respuesta.status + " · " + texto);
    return texto === "" ? null : JSON.parse(texto);
  }

  const marcas = (codigos) => codigos.map((codigo) => '"' + codigo + '"').join(",");

  return {
    base,
    insertar(tabla, fila) {
      return pedir("/rest/v1/" + tabla, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(fila),
      }).then((filas) => filas[0]);
    },
    listar(tabla, columnas = "codigo") {
      return pedir("/rest/v1/" + tabla + "?select=" + columnas + "&limit=1000");
    },
    borrar(tabla, codigos) {
      if (codigos.length === 0) return Promise.resolve([]);
      return pedir("/rest/v1/" + tabla + "?codigo=in.(" + marcas(codigos) + ")", {
        method: "DELETE",
        headers: { Prefer: "return=representation" },
      });
    },
    async borrarPngs(codigos) {
      if (codigos.length === 0) return;
      await pedir("/storage/v1/object/certificados-qr", {
        method: "DELETE",
        body: JSON.stringify({ prefixes: codigos.map((codigo) => codigo + ".png") }),
      }).catch(() => null);
    },
  };
}
