import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

// Puppeteer no es dependencia del prototipo: se toma del checkout donde esté instalado.
const desde = process.env.PUPPETEER_DESDE;
if (!desde) {
  console.error("Falta PUPPETEER_DESDE apuntando al package.json del checkout que tiene puppeteer instalado.");
  process.exit(1);
}
const { default: puppeteer } = await import(pathToFileURL(createRequire(desde).resolve("puppeteer")).href);

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, "..");
const CAPTURAS = join(AQUI, "capturas");
const PUERTO = Number(process.env.PUERTO ?? 4748);
const URL_BASE = "http://127.0.0.1:" + PUERTO;
const PLANILLA = resolve(process.argv[2] ?? join(AQUI, "planilla-prueba.xlsx"));
const TABLA_QUE_NO_EXISTE = "capacitacion_inexistente";

mkdirSync(CAPTURAS, { recursive: true });

async function hayServidor() {
  try {
    return (await fetch(URL_BASE + "/api/salud")).ok;
  } catch {
    return false;
  }
}

// El corte se provoca con configuración: la hoja apunta a una tabla que PostgREST no encuentra.
async function levantar(tablaCapacitacion) {
  if (await hayServidor()) throw new Error("El puerto " + PUERTO + " ya está ocupado por otro proceso.");
  const proceso = spawn(process.execPath, ["--env-file-if-exists=../../.env", "servidor.mjs"], {
    cwd: APP,
    env: { ...process.env, PUERTO: String(PUERTO), TABLA_CAPACITACION: tablaCapacitacion },
    stdio: "ignore",
  });
  for (let intento = 0; intento < 100; intento++) {
    if (await hayServidor()) return proceso;
    await esperar(100);
  }
  proceso.kill();
  throw new Error("El servidor no respondió en " + URL_BASE);
}

async function bajar(proceso) {
  if (proceso.exitCode !== null) return;
  proceso.kill();
  await new Promise((resolver) => proceso.once("exit", resolver));
  for (let intento = 0; intento < 50; intento++) {
    if (!(await hayServidor())) return;
    await esperar(100);
  }
}

const navegador = await puppeteer.launch({ headless: true });
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 1100, height: 900 });
let servidor = await levantar("capacitacion");

try {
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

  await bajar(servidor);
  servidor = await levantar(TABLA_QUE_NO_EXISTE);

  await pagina.click("#escribir");
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "1", { timeout: 20000 });
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "0", { timeout: 120000 });
  await pagina.waitForFunction(() => document.querySelector("#resultados-hojas button") !== null, { timeout: 20000 });
  await esperarQrPintado(1);
  console.log("Resultado: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));
  imprimir("Resultado", await leerBloques("#resultados-hojas", ".celda-resultado"));
  await pagina.screenshot({ path: join(CAPTURAS, "2-resultado.png"), fullPage: true });

  await bajar(servidor);
  servidor = await levantar("capacitacion");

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

  const escritas = estados.flatMap((h) => h.filas.filter((f) => f.tipo === "escrita"));
  if (escritas.length !== 2 || escritas.some((f) => !f.qr_url)) process.exitCode = 2;
} finally {
  await bajar(servidor).catch(() => {});
  await navegador.close();
}
