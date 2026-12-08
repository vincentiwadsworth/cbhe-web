import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Puppeteer no es dependencia del prototipo: se toma del checkout donde esté instalado.
const desde = process.env.PUPPETEER_DESDE;
if (!desde) {
  console.error("Falta PUPPETEER_DESDE apuntando al package.json del checkout que tiene puppeteer instalado.");
  process.exit(1);
}
const { default: puppeteer } = await import(pathToFileURL(createRequire(desde).resolve("puppeteer")).href);

const AQUI = dirname(fileURLToPath(import.meta.url));
const CAPTURAS = join(AQUI, "capturas");
const URL_BASE = process.env.URL_PROTOTIPO ?? "http://127.0.0.1:4747";
const PLANILLA = resolve(process.argv[2] ?? join(AQUI, "planilla-prueba.xlsx"));

mkdirSync(CAPTURAS, { recursive: true });

const navegador = await puppeteer.launch({ headless: true });
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 1100, height: 900 });
await pagina.goto(URL_BASE, { waitUntil: "networkidle0" });

// Cada bloque de hoja: título, número y estado de cada fila, y el botón que ofrece.
const leerBloques = (selector, celda) =>
  pagina.$$eval(
    selector + " .hoja",
    (bloques, clase) =>
      bloques.map((bloque) => ({
        titulo: bloque.querySelector("h3")?.textContent ?? "",
        filas: [...bloque.querySelectorAll("tbody tr")].map((tr) => {
          const numero = tr.querySelector(".celda-numero")?.innerText ?? "";
          const texto = tr.querySelector(clase)?.innerText ?? "";
          return "fila " + numero + " · " + texto.replace(/\n/g, " / ");
        }),
        boton: bloque.querySelector("button")?.textContent ?? null,
      })),
    celda,
  );

// El estado pasa a "escrita" antes de que el PNG del QR termine de decodificar: la captura espera la imagen pintada.
const esperarQrPintado = (cantidad) =>
  pagina.waitForFunction(
    (esperadas) => {
      const imagenes = [...document.querySelectorAll("#resultados-hojas img")];
      return imagenes.length === esperadas && imagenes.every((imagen) => imagen.complete && imagen.naturalWidth > 0);
    },
    { timeout: 30000 },
    cantidad,
  );

const imprimir = (titulo, bloques) => {
  console.log(titulo + ":");
  for (const bloque of bloques) {
    console.log("  " + bloque.titulo);
    for (const fila of bloque.filas) console.log("    " + fila);
    if (bloque.boton) console.log("    [botón] " + bloque.boton);
  }
};

console.log("Salud: " + (await pagina.$eval("#salud-texto", (n) => n.textContent)));
console.log("Vacío: " + (await pagina.$eval("#zona", (n) => n.innerText.replace(/\n/g, " · "))));
await pagina.screenshot({ path: join(CAPTURAS, "0-vacio.png"), fullPage: true });

await (await pagina.$("#archivo")).uploadFile(PLANILLA);
await pagina.waitForSelector("#validacion:not([hidden])", { timeout: 20000 });
console.log("Resumen: " + (await pagina.$eval("#resumen", (n) => n.textContent)));
imprimir("Revisión", await leerBloques("#hojas", ".celda-estado"));
console.log("Botón: " + (await pagina.$eval("#escribir", (n) => n.textContent)));
await pagina.screenshot({ path: join(CAPTURAS, "1-revision.png"), fullPage: true });

await pagina.click("#escribir");
await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "1", { timeout: 20000 });
await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "0", { timeout: 120000 });
await pagina.waitForFunction(() => document.querySelector("#resultados-hojas button") !== null, { timeout: 20000 });
await esperarQrPintado(1);
console.log("Resultado: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));
imprimir("Resultado", await leerBloques("#resultados-hojas", ".celda-resultado"));
await pagina.screenshot({ path: join(CAPTURAS, "2-resultado.png"), fullPage: true });

await pagina.click("#resultados-hojas button");
await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "1", { timeout: 20000 });
await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "0", { timeout: 120000 });
await esperarQrPintado(2);
console.log("Reintento: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));
imprimir("Después del reintento", await leerBloques("#resultados-hojas", ".celda-resultado"));
console.log("Revisión después del reintento: " + (await pagina.$eval("#resumen", (n) => n.textContent)));
imprimir("Revisión actualizada", await leerBloques("#hojas", ".celda-estado"));

const estados = await pagina.$eval("#crudo-resultado", (n) => JSON.parse(n.textContent));
for (const hoja of estados) {
  for (const fila of hoja.filas) {
    console.log("  " + hoja.hoja + " fila " + fila.numero + " · " + fila.tipo + (fila.codigo ? " · " + fila.codigo : "") + (fila.mensaje ? " · " + fila.mensaje : ""));
  }
}

await pagina.screenshot({ path: join(CAPTURAS, "3-reintento.png"), fullPage: true });
console.log("Capturas: " + ["0-vacio.png", "1-revision.png", "2-resultado.png", "3-reintento.png"].map((n) => join(CAPTURAS, n)).join(", "));
console.log("CODIGOS=" + estados.flatMap((h) => h.filas.filter((f) => f.codigo).map((f) => f.codigo)).join(","));
console.log("QR_PINTADOS=" + (await pagina.$$eval("#resultados-hojas img", (imagenes) => imagenes.filter((imagen) => imagen.complete && imagen.naturalWidth > 0).length)));

await navegador.close();
const escritas = estados.flatMap((h) => h.filas.filter((f) => f.tipo === "escrita"));
if (escritas.length === 0 || escritas.some((f) => !f.qr_url)) process.exit(2);
