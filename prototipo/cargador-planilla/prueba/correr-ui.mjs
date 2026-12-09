import { spawn, spawnSync } from "node:child_process";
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
const LARGA = join(AQUI, "planilla-60.xlsx");
const UNA_HOJA = join(AQUI, "planilla-una-hoja.xlsx");
const TABLA_QUE_NO_EXISTE = "capacitacion_inexistente";

mkdirSync(CAPTURAS, { recursive: true });
for (const [archivo, extra] of [[PLANILLA, []], [LARGA, ["--filas=60"]], [UNA_HOJA, ["--solo=capacitaciones", "--filas=5"]]]) {
  spawnSync(process.execPath, ["prueba/armar-planilla.mjs", archivo, ...extra], { cwd: APP, stdio: "ignore" });
}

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

const navegador = await puppeteer.launch({ headless: true, ignoreDefaultArgs: ["--hide-scrollbars"] });
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 1280, height: 900 });
await pagina.setRequestInterception(true);
let interceptarQr = false;
pagina.on("request", (peticion) => {
  if (interceptarQr && peticion.url().includes("/api/estado")) {
    peticion.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ filas: [] }) });
    return;
  }
  peticion.continue();
});

let servidor = await levantar("capacitacion");

const captura = async (nombre, opciones = {}) => {
  await esperar(250);
  await pagina.screenshot({ path: join(CAPTURAS, nombre + ".png"), fullPage: opciones.pantallaCompleta ?? false });
  console.log("Captura: " + nombre);
};
const ancho = async (valor) => {
  await pagina.setViewport({ width: valor, height: valor === 390 ? 844 : 900 });
  await esperar(300);
};
const subir = async (archivo) => {
  await (await pagina.$("#archivo")).uploadFile(archivo);
  await pagina.waitForSelector("#validacion:not([hidden])", { timeout: 20000 });
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "0", { timeout: 20000 });
};

try {
  await pagina.goto(URL_BASE, { waitUntil: "networkidle0" });
  console.log("Salud: " + (await pagina.$eval("#salud-texto", (n) => n.textContent)));
  console.log("Vacío: " + (await pagina.$eval("#zona", (n) => n.innerText.replace(/\n/g, " · "))));
  await captura("0-vacio-1280", { pantallaCompleta: true });
  await ancho(390);
  await captura("0-vacio-390", { pantallaCompleta: true });
  await ancho(1280);

  await subir(LARGA);
  console.log("Larga: " + (await pagina.$eval("#resumen", (n) => n.textContent)));
  await captura("1-revision-60-1280");
  await pagina.evaluate(() => window.scrollTo(0, 1400));
  await captura("2-revision-60-scroll-1280");
  await ancho(390);
  await captura("3-revision-60-390");
  await pagina.evaluate(() => window.scrollTo(0, 0));
  await esperar(300);
  const anchoScroll = await pagina.evaluate(() => document.documentElement.clientWidth);
  await pagina.mouse.move(anchoScroll + 6, 200);
  await pagina.mouse.down();
  await pagina.mouse.move(anchoScroll + 6, 520, { steps: 8 });
  await pagina.mouse.up();
  await esperar(300);
  console.log("390 scrollbar: " + (await pagina.evaluate(() => window.scrollY)));
  await pagina.mouse.move(200, 400);
  await pagina.mouse.wheel({ deltaY: 700 });
  await esperar(400);
  console.log("390 rueda: " + (await pagina.evaluate(() => window.scrollY)));
  await pagina.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await esperar(400);
  const fin390 = await pagina.evaluate(() => {
    const ultima = document.querySelector("#hojas .hoja:last-child tbody tr:last-child");
    const barra = document.getElementById("barra-acciones");
    return {
      scrollY: window.scrollY,
      max: document.scrollingElement.scrollHeight - window.innerHeight,
      ultimaAbajo: Math.round(ultima.getBoundingClientRect().bottom),
      barraArriba: Math.round(barra.getBoundingClientRect().top),
      barraAlto: Math.round(barra.getBoundingClientRect().height),
      reserva: getComputedStyle(document.body).paddingBottom,
    };
  });
  console.log("390 fin: " + JSON.stringify(fin390));
  await captura("10-revision-390-final");
  if (fin390.ultimaAbajo > fin390.barraArriba) console.log("FALLA: la barra tapa la tarjeta");
  await ancho(1280);
  await pagina.evaluate(() => window.scrollTo(0, 0));

  await subir(PLANILLA);
  console.log("Resumen: " + (await pagina.$eval("#resumen", (n) => n.textContent)));
  await captura("4-revision-1280", { pantallaCompleta: true });

  await pagina.click("#incluir");
  await esperar(200);
  const conTilde = await pagina.$eval("#resumen", (n) => n.textContent);
  const evidencia = await pagina.$eval("#hojas", (n) => n.innerText.includes("se incluirá"));
  console.log("Con tilde: " + conTilde + " · evidencia del duplicado: " + evidencia);
  await captura("5-revision-duplicadas-1280", { pantallaCompleta: true });
  await pagina.click("#incluir");
  await esperar(200);

  await pagina.click("#escribir");
  await pagina.waitForSelector("#dialogo[open]", { timeout: 10000 });
  console.log("Diálogo: " + (await pagina.$eval("#dialogo", (n) => n.innerText.replace(/\n/g, " / "))));
  await captura("6-confirmacion-1280");
  await ancho(390);
  await captura("6-confirmacion-390");
  await ancho(1280);

  await bajar(servidor);
  servidor = await levantar(TABLA_QUE_NO_EXISTE);
  interceptarQr = true;
  await pagina.click("#dialogo-aceptar");
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "1", { timeout: 20000 });
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "0", { timeout: 180000 });
  await pagina.waitForSelector(".qr-reintento", { timeout: 20000 });
  console.log("Resultado: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));
  console.log("QR vencido: " + (await pagina.$eval(".qr-reintento", (n) => n.closest("td").innerText.replace(/\n/g, " / "))));
  await captura("7-resultado-qr-vencido-1280", { pantallaCompleta: true });
  await ancho(390);
  await captura("7-resultado-qr-vencido-390", { pantallaCompleta: true });
  await ancho(1280);

  interceptarQr = false;
  await pagina.click(".qr-reintento");
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "1", { timeout: 20000 });
  await pagina.waitForFunction(
    () => {
      const imagenes = [...document.querySelectorAll("#resultados-hojas img")];
      return imagenes.length === 1 && imagenes.every((imagen) => imagen.complete && imagen.naturalWidth > 0);
    },
    { timeout: 60000 },
  );
  console.log("QR recuperado: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));

  await bajar(servidor);
  servidor = await levantar("capacitacion");
  await pagina.click("#resultados-hojas button");
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "1", { timeout: 20000 });
  await pagina.waitForFunction(() => document.documentElement.dataset.enCurso === "0", { timeout: 120000 });
  await pagina.waitForFunction(
    () => {
      const imagenes = [...document.querySelectorAll("#resultados-hojas img")];
      return imagenes.length >= 2 && imagenes.every((imagen) => imagen.complete && imagen.naturalWidth > 0);
    },
    { timeout: 60000 },
  );
  console.log("Resultado final: " + (await pagina.$eval("#resumen-resultado", (n) => n.textContent)));
  console.log("QR pintados: " + (await pagina.$$eval("#resultados-hojas img", (n) => n.length)));
  console.log("Código bajo el QR: " + (await pagina.$eval(".qr-codigo", (n) => n.textContent)));
  console.log("Ancho del QR: " + (await pagina.$eval(".qr-marco img", (n) => n.getBoundingClientRect().width)));
  console.log("Generando restante: " + (await pagina.evaluate(() => document.querySelectorAll("#resultados-hojas .qr-espera").length)));
  await captura("8-resultado-qr-1280", { pantallaCompleta: true });
  await ancho(390);
  await captura("8-resultado-qr-390", { pantallaCompleta: true });
  await ancho(1280);

  const estados = await pagina.$eval("#crudo-resultado", (n) => JSON.parse(n.textContent));
  console.log("CODIGOS=" + estados.flatMap((h) => h.filas.filter((f) => f.codigo).map((f) => f.codigo)).join(","));

  await subir(UNA_HOJA);
  console.log("Una hoja: " + (await pagina.$eval("#resumen", (n) => n.textContent)));
  console.log("Faltante: " + (await pagina.$eval("#faltante", (n) => n.innerText.replace(/\n/g, " / "))));
  console.log("Botón: " + (await pagina.$eval("#escribir", (n) => n.textContent + " · deshabilitado=" + n.disabled)));
  await captura("9-una-hoja-1280", { pantallaCompleta: true });
  await pagina.click("#escribir");
  await pagina.waitForSelector("#dialogo[open]", { timeout: 10000 });
  console.log("Diálogo una hoja: " + (await pagina.$eval("#dialogo", (n) => n.innerText.replace(/\n/g, " / "))));
  await pagina.click("#dialogo-cancelar");
} finally {
  await bajar(servidor).catch(() => {});
  await navegador.close();
}