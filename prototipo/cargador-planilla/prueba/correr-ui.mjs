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
await pagina.waitForFunction(() => !document.getElementById("escribir").disabled, { timeout: 20000 });

console.log("Resumen: " + (await pagina.$eval("#resumen", (n) => n.textContent)));
console.log("Filas:");
console.log(
  await pagina.$$eval("#tabla-filas tbody tr", (filas) =>
    filas.map((fila) => "  fila " + fila.children[0].textContent + " | " + fila.children[1].textContent + " | " + fila.children[2].innerText.replace(/\n/g, " / ")).join("\n"),
  ),
);
console.log("Avisos: " + (await pagina.$eval("#avisos", (n) => n.innerText.trim() || "(ninguno)")));
await pagina.screenshot({ path: join(CAPTURAS, "1-validacion.png"), fullPage: true });

console.log("Botón: " + (await pagina.$eval("#escribir", (n) => n.textContent)));
await pagina.click("#escribir");
await pagina.waitForFunction(() => /Listo:|no apareció/.test(document.getElementById("resumen-resultado").textContent), { timeout: 90000 });
await new Promise((r) => setTimeout(r, 500));

console.log("Resultado: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));
const resultados = await pagina.$eval("#crudo-resultado", (n) => JSON.parse(n.textContent));
console.log("Filas escritas: " + resultados.length);
for (const fila of resultados) console.log("  fila " + fila.numero + " | codigo " + fila.codigo + " | qr_url " + (fila.qr_url ?? "SIN QR"));

await pagina.waitForFunction(
  () => {
    const imagenes = [...document.querySelectorAll("#tabla-resultado img")];
    return imagenes.length > 0 && imagenes.every((imagen) => imagen.complete && imagen.naturalWidth > 0);
  },
  { timeout: 20000 },
);
const imagenes = await pagina.$$eval("#tabla-resultado img", (nodos) => nodos.map((n) => n.naturalWidth + "x" + n.naturalHeight));
console.log("QR pintados: " + imagenes.join(", "));
await pagina.screenshot({ path: join(CAPTURAS, "2-resultado.png"), fullPage: true });

console.log("Capturas: " + join(CAPTURAS, "1-validacion.png") + " y " + join(CAPTURAS, "2-resultado.png"));
console.log("CODIGOS=" + resultados.map((f) => f.codigo).join(","));

await navegador.close();
if (resultados.length === 0 || resultados.some((f) => !f.qr_url)) process.exit(2);
