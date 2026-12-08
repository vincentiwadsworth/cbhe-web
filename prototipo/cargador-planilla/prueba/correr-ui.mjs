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

console.log("Salud: " + (await pagina.$eval("#salud", (n) => n.textContent)));
const entrada = await pagina.$("#archivo");
await entrada.uploadFile(PLANILLA);
await pagina.waitForSelector("#validacion:not([hidden])", { timeout: 20000 });

console.log("Resumen: " + (await pagina.$eval("#resumen", (n) => n.textContent)));
console.log("Hojas:");
console.log(
  await pagina.$$eval("#hojas .hoja", (bloques) =>
    bloques
      .map((bloque) => {
        const titulo = bloque.querySelector("h3").textContent;
        const filas = [...bloque.querySelectorAll("tr")].slice(1).map((tr) => {
          const celdas = [...tr.children].map((celda) => celda.innerText.replace(/\n/g, " / "));
          return "    " + celdas.join(" | ");
        });
        const extra = [...bloque.querySelectorAll(":scope > .aviso, :scope > .problema")].map((n) => "    " + n.innerText);
        return "  " + titulo + "\n" + [...filas, ...extra].join("\n");
      })
      .join("\n"),
  ),
);
console.log("Botón: " + (await pagina.$eval("#escribir", (n) => n.textContent)));
await pagina.screenshot({ path: join(CAPTURAS, "1-revision.png"), fullPage: true });

await pagina.click("#escribir");
await pagina.waitForFunction(() => /filas? escritas?/.test(document.getElementById("resumen-resultado").textContent), { timeout: 90000 });
await pagina.waitForFunction(
  () => {
    const imagenes = [...document.querySelectorAll("#resultados-hojas img")];
    return imagenes.length > 0 && imagenes.every((imagen) => imagen.complete && imagen.naturalWidth > 0);
  },
  { timeout: 30000 },
);
console.log("Resultado: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));
console.log(
  await pagina.$$eval("#resultados-hojas .hoja", (bloques) =>
    bloques
      .map((bloque) => {
        const titulo = bloque.querySelector("h3").textContent;
        const filas = [...bloque.querySelectorAll("tr")].slice(1).map((tr) => {
          const celdas = [...tr.children].map((celda) => celda.innerText.replace(/\n/g, " ") || "(QR)");
          return "    " + celdas.join(" | ");
        });
        return "  " + titulo + "\n" + filas.join("\n");
      })
      .join("\n"),
  ),
);

const resultados = await pagina.$eval("#crudo-resultado", (n) => JSON.parse(n.textContent));
for (const fila of resultados) console.log("  " + fila.hoja + " fila " + fila.numero + " · " + fila.codigo + " · qr_url " + (fila.qr_url ?? "SIN QR"));

await pagina.screenshot({ path: join(CAPTURAS, "2-resultado.png"), fullPage: true });
console.log("Capturas: " + join(CAPTURAS, "1-revision.png") + " y " + join(CAPTURAS, "2-resultado.png"));
console.log("CODIGOS=" + resultados.map((f) => f.codigo).join(","));
console.log("QR_PINTADOS=" + (await pagina.$$eval("#resultados-hojas img", (n) => n.length)));

await navegador.close();
if (resultados.length === 0 || resultados.some((f) => !f.qr_url)) process.exit(2);
