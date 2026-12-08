import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leerEntorno } from "../lib/supabase.mjs";

// Borra las filas de prueba por código y el PNG que la base subió al bucket. Verifica que no quede nada.
const RAIZ_REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function cargarEnv() {
  if (process.env.SUPABASE_SECRET_KEY) return;
  const texto = readFileSync(join(RAIZ_REPO, ".env"), "utf8");
  for (const linea of texto.split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith("#")) continue;
    const corte = limpia.indexOf("=");
    if (corte === -1) continue;
    const clave = limpia.slice(0, corte).trim();
    if (!process.env[clave]) process.env[clave] = limpia.slice(corte + 1).trim();
  }
}
cargarEnv();

const entorno = leerEntorno();
if (entorno.faltantes.length > 0) {
  console.error("Faltan credenciales: " + entorno.faltantes.join(", "));
  process.exit(1);
}

const codigos = process.argv.slice(2).filter((codigo) => codigo.startsWith("CBHE-"));
if (codigos.length === 0) {
  console.error("Uso: node prueba/limpiar.mjs CBHE-C-xxxx CBHE-C-yyyy");
  process.exit(1);
}

const cabeceras = { apikey: entorno.clave, Authorization: "Bearer " + entorno.clave, "Content-Type": "application/json" };

async function borrarFilas() {
  const lista = codigos.map((codigo) => '"' + codigo + '"').join(",");
  const respuesta = await fetch(entorno.url + "/rest/v1/" + tabla + "?codigo=in.(" + lista + ")", {
    method: "DELETE",
    headers: { ...cabeceras, Prefer: "return=representation" },
  });
  const cuerpo = await respuesta.text();
  if (!respuesta.ok) throw new Error("DELETE filas (" + respuesta.status + "): " + cuerpo);
  return JSON.parse(cuerpo);
}

async function borrarPngs() {
  const respuesta = await fetch(entorno.url + "/storage/v1/object/certificados-qr", {
    method: "DELETE",
    headers: cabeceras,
    body: JSON.stringify({ prefixes: codigos.map((codigo) => codigo + ".png") }),
  });
  const cuerpo = await respuesta.text();
  if (!respuesta.ok) console.log("Storage respondió " + respuesta.status + " al borrar PNG: " + cuerpo);
  return cuerpo;
}

const tabla = codigos[0].startsWith("CBHE-S-") ? "sello" : "capacitacion";
const borradas = await borrarFilas();
console.log("Filas borradas de " + tabla + ": " + borradas.length);
for (const fila of borradas) console.log("  " + fila.codigo + " | " + (fila.cursante_nombre ?? fila.empresa_nombre) + " | qr_url " + fila.qr_url);
await borrarPngs();

const control = await fetch(entorno.url + "/rest/v1/" + tabla + "?codigo=in.(" + codigos.map((c) => '"' + c + '"').join(",") + ")&select=codigo", { headers: cabeceras });
const restantes = await control.json();
console.log("Códigos que siguen en la base: " + (restantes.length === 0 ? "ninguno" : JSON.stringify(restantes)));

for (const codigo of codigos) {
  const png = entorno.url + "/storage/v1/object/public/certificados-qr/" + codigo + ".png";
  const respuesta = await fetch(png);
  console.log("PNG " + codigo + ".png: HTTP " + respuesta.status);
}
