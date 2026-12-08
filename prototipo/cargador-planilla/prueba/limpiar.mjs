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
  console.error("Uso: node prueba/limpiar.mjs CBHE-C-xxxx CBHE-S-yyyy");
  process.exit(1);
}

const cabeceras = { apikey: entorno.clave, Authorization: "Bearer " + entorno.clave, "Content-Type": "application/json" };
const tablaDe = (codigo) => (codigo.startsWith("CBHE-S-") ? "sello" : "capacitacion");
const porTabla = new Map();
for (const codigo of codigos) {
  const tabla = tablaDe(codigo);
  porTabla.set(tabla, [...(porTabla.get(tabla) ?? []), codigo]);
}

for (const [tabla, lista] of porTabla) {
  const filtro = lista.map((codigo) => '"' + codigo + '"').join(",");
  const respuesta = await fetch(entorno.url + "/rest/v1/" + tabla + "?codigo=in.(" + filtro + ")", {
    method: "DELETE",
    headers: { ...cabeceras, Prefer: "return=representation" },
  });
  const cuerpo = await respuesta.text();
  if (!respuesta.ok) throw new Error("DELETE " + tabla + " (" + respuesta.status + "): " + cuerpo);
  const borradas = JSON.parse(cuerpo);
  console.log("Borradas de " + tabla + ": " + borradas.length);
  for (const fila of borradas) console.log("  " + fila.codigo + " | " + (fila.cursante_nombre ?? fila.empresa_nombre));
}

const respuestaStorage = await fetch(entorno.url + "/storage/v1/object/certificados-qr", {
  method: "DELETE",
  headers: cabeceras,
  body: JSON.stringify({ prefixes: codigos.map((codigo) => codigo + ".png") }),
});
console.log("Storage: HTTP " + respuestaStorage.status);

for (const [tabla, lista] of porTabla) {
  const filtro = lista.map((codigo) => '"' + codigo + '"').join(",");
  const control = await fetch(entorno.url + "/rest/v1/" + tabla + "?codigo=in.(" + filtro + ")&select=codigo", { headers: cabeceras });
  const restantes = await control.json();
  console.log("Quedan en " + tabla + ": " + (restantes.length === 0 ? "ninguno" : JSON.stringify(restantes)));
}

for (const codigo of codigos) {
  const png = entorno.url + "/storage/v1/object/public/certificados-qr/" + codigo + ".png?v=" + Date.now();
  console.log("PNG " + codigo + ": HTTP " + (await fetch(png)).status);
}
