// Aceptación del cargador: arma los libros, abre el HTML desde una carpeta vacía con file:// y recorre los seis criterios.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { REPO, HERRAMIENTA, leerEnv, verificarEnv, armarLibro, serialDesdeFecha, crearAdmin, cargarSheetJS } from "./libreria.mjs";

const CAPTURAS = join(import.meta.dirname, "capturas");
const RAIZ_TEMPORAL = join(process.env.TEMP, "cargador-planilla-prueba");
const ID = randomUUID().slice(0, 8);
const TRABAJO = join(RAIZ_TEMPORAL, ID);
const SOLO_HTML = join(TRABAJO, "solo-html");
const LIBROS = join(TRABAJO, "libros");
const SUFIJO = randomUUID().slice(0, 6).toUpperCase();

const ENCABEZADO_CAPACITACIONES = ["cursante_nombre", "nombre_capacitacion", "fecha_emision", "fecha_expiracion"];
const ENCABEZADO_SELLOS = ["empresa_nombre", "tipo_certificado", "fecha_emision", "fecha_expiracion"];
const RESULTADOS = [];

function paso(texto) {
  console.log("\n== " + texto);
}
function dato(texto) {
  console.log("   " + texto);
}
function comprobar(condicion, mensaje) {
  if (!condicion) throw new Error("FALLA: " + mensaje);
  console.log("   ok · " + mensaje);
}
const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

async function cargarPlaywright() {
  const candidatos = [];
  if (process.env.PLAYWRIGHT_DESDE) candidatos.push(process.env.PLAYWRIGHT_DESDE);
  candidatos.push(join(import.meta.dirname, "package.json"));
  try {
    const global = execFileSync("npm", ["root", "-g"], { encoding: "utf8", shell: true }).trim();
    candidatos.push(join(global, "@playwright", "cli", "node_modules", "playwright", "package.json"));
    candidatos.push(join(global, "playwright", "package.json"));
  } catch {
    // npm no responde: quedan los candidatos locales.
  }
  for (const candidato of candidatos) {
    try {
      const ruta = createRequire(candidato).resolve("playwright");
      const modulo = await import(pathToFileURL(ruta).href);
      return modulo.default ?? modulo;
    } catch {
      // Siguiente candidato.
    }
  }
  throw new Error("No se encontró Playwright. Instalá playwright@1.65 en herramientas/prueba o apuntá PLAYWRIGHT_DESDE al package.json que lo tiene.");
}

function prepararCarpetas() {
  rmSync(TRABAJO, { recursive: true, force: true });
  mkdirSync(SOLO_HTML, { recursive: true });
  mkdirSync(LIBROS, { recursive: true });
  mkdirSync(CAPTURAS, { recursive: true });
  copyFileSync(HERRAMIENTA, join(SOLO_HTML, "cargador-planilla.html"));
}

function armarLibros() {
  const cap = (sufijo) => "CARGADOR PRUEBA " + SUFIJO + " " + sufijo;
  const sello = (sufijo) => "EMPRESA PRUEBA " + SUFIJO + " " + sufijo;

  const dosHojas = armarLibro({
    Capacitaciones: [
      ENCABEZADO_CAPACITACIONES,
      [cap("UNO").replace("PRUEBA " + SUFIJO, "  PRUEBA   " + SUFIJO), "Uso de extintores", serialDesdeFecha(new Date(2026, 2, 15)), null],
      [cap("DOS"), "Primeros auxilios", "15/04/2026", "15/04/2028"],
    ],
    Sellos: [ENCABEZADO_SELLOS, [sello("UNO"), "Sello CBHE", serialDesdeFecha(new Date(2026, 4, 10)), null]],
  });

  const hojaInvalida = armarLibro({
    Capacitaciones: [ENCABEZADO_CAPACITACIONES, [cap("TRES"), "Trabajo en altura", serialDesdeFecha(new Date(2026, 6, 1)), null]],
    Sellos: [
      ENCABEZADO_SELLOS,
      [sello("DOS"), "Sello CBHE", "2026-08-01", null],
      [null, "Sello CBHE", "2026-08-02", null],
    ],
  });

  const reintento = armarLibro({
    Capacitaciones: [ENCABEZADO_CAPACITACIONES, [cap("CUATRO"), "Inducción", "2026-09-01", null]],
    Sellos: [ENCABEZADO_SELLOS, [sello("TRES"), "Sello CBHE", "2026-09-02", null]],
  });

  const rutas = {
    dosHojas: join(LIBROS, "dos-hojas.xlsx"),
    hojaInvalida: join(LIBROS, "hoja-invalida.xlsx"),
    reintento: join(LIBROS, "reintento.xlsx"),
  };
  writeFileSync(rutas.dosHojas, dosHojas);
  writeFileSync(rutas.hojaInvalida, hojaInvalida);
  writeFileSync(rutas.reintento, reintento);
  return rutas;
}

const env = leerEnv();
verificarEnv(env);
prepararCarpetas();
const rutas = armarLibros();
const admin = crearAdmin(env);
const base = env.VITE_SUPABASE_URL.replace(/\/$/, "");

/** Borra lo que la corrida dejó en las copias; también corre cuando un paso falla. */
async function limpiarCopias() {
  const cap = await admin.listar(tablas.capacitacion, "codigo,cursante_nombre").catch(() => []);
  const sel = await admin.listar(tablas.sello, "codigo,empresa_nombre").catch(() => []);
  const codigosCap = cap.filter((fila) => String(fila.cursante_nombre ?? "").includes(SUFIJO)).map((fila) => fila.codigo);
  const codigosSel = sel.filter((fila) => String(fila.empresa_nombre ?? "").includes(SUFIJO)).map((fila) => fila.codigo);
  if (codigosCap.length > 0) await admin.borrar(tablas.capacitacion, codigosCap).catch(() => []);
  if (codigosSel.length > 0) await admin.borrar(tablas.sello, codigosSel).catch(() => []);
  await admin.borrarPngs([...codigosCap, ...codigosSel]).catch(() => null);
  return { capacitacion: codigosCap.length, sello: codigosSel.length };
}

const tablas = (await (await fetch(base + "/functions/v1/emitir-planilla")).json()).tablas;
paso("Tablas que anuncia la función");
dato(JSON.stringify(tablas));
comprobar(Object.values(tablas).every((nombre) => nombre.endsWith("_test")), "la función escribe en las copias");

const inicial = {
  capacitacion: (await admin.listar(tablas.capacitacion, "codigo")).length,
  sello: (await admin.listar(tablas.sello, "codigo")).length,
};
dato("Filas iniciales: " + tablas.capacitacion + " " + inicial.capacitacion + " · " + tablas.sello + " " + inicial.sello);

paso("Fila ya cargada de partida");
const semilla = await admin.insertar(tablas.capacitacion, {
  cursante_nombre: "Cargador Prueba " + SUFIJO + " Uno",
  nombre_capacitacion: "Uso de extintores",
  fecha_emision: "2026-03-15",
});
dato("Insertada " + semilla.codigo + " · Cargador Prueba " + SUFIJO + " Uno");

const { chromium } = await cargarPlaywright();
const navegador = await chromium.launch({ headless: true });
const contexto = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
const pagina = await contexto.newPage();
const erroresDePagina = [];
pagina.on("pageerror", (error) => erroresDePagina.push(error.message));

const captura = async (nombre) => {
  await esperar(250);
  await pagina.screenshot({ path: join(CAPTURAS, nombre + ".png"), fullPage: true });
  dato("Captura: herramientas/prueba/capturas/" + nombre + ".png");
};

const tarjetaRevision = (nombre) => pagina.locator("#hojas .hoja").filter({ hasText: nombre });
const filasDe = async (locador) => locador.locator("tbody tr").allInnerTexts();

async function abrirLibro(ruta) {
  await pagina.setInputFiles("#archivo", ruta);
  await pagina.waitForFunction(
    () => !document.getElementById("validacion").hidden || !document.getElementById("mensaje").hidden,
    null,
    { timeout: 30000 },
  );
  const mensaje = await pagina.$eval("#mensaje", (nodo) => (nodo.hidden ? "" : nodo.innerText.trim()));
  if (mensaje !== "") throw new Error("La herramienta no leyó el libro: " + mensaje);
  await esperar(100);
}

async function confirmarEmision() {
  await pagina.click("#escribir");
  await pagina.waitForSelector("#dialogo[open]", { timeout: 5000 });
  await pagina.click("#dialogo-aceptar");
  await esperar(500);
  await pagina.waitForFunction(
    () => {
      const panel = document.getElementById("resultado");
      return !panel.hidden && panel.getAttribute("aria-busy") === "false";
    },
    null,
    { timeout: 180000 },
  );
}

async function esperarQr(cantidad) {
  await pagina.waitForFunction(
    (esperadas) => {
      const imagenes = [...document.querySelectorAll("#resultados-hojas img")];
      return imagenes.length >= esperadas && imagenes.every((imagen) => imagen.complete && imagen.naturalWidth > 0);
    },
    cantidad,
    { timeout: 90000 },
  );
}

const codigosDe = (textos) => [...new Set(textos.flatMap((texto) => texto.match(/CBHE-[CS]-[A-Za-z0-9]+/g) ?? []))];

try {
  paso("A · El HTML suelto se abre con file://");
  comprobar(readdirSync(SOLO_HTML).length === 1, "la carpeta de apertura tiene solo el HTML");
  const url = pathToFileURL(join(SOLO_HTML, "cargador-planilla.html")).href;
  await pagina.goto(url, { waitUntil: "load" });
  await pagina.waitForFunction(() => document.getElementById("salud-texto").textContent === "Base conectada", null, { timeout: 30000 });
  dato("Origen: " + (await pagina.evaluate(() => location.protocol + "//" + location.host)));
  dato("Salud: " + (await pagina.$eval("#salud-texto", (nodo) => nodo.textContent)));

  paso("A · La plantilla que descarga el programa trae las dos hojas");
  const [descarga] = await Promise.all([pagina.waitForEvent("download"), pagina.click("#plantilla")]);
  const rutaPlantilla = join(LIBROS, "plantilla-descargada.xlsx");
  await descarga.saveAs(rutaPlantilla);
  const XLSX = cargarSheetJS();
  const plantilla = XLSX.read(readFileSync(rutaPlantilla), { type: "buffer" });
  comprobar(plantilla.SheetNames.join(",") === "Capacitaciones,Sellos", "trae las hojas Capacitaciones y Sellos");
  const encabezadoDe = (nombre) => XLSX.utils.sheet_to_json(plantilla.Sheets[nombre], { header: 1 })[0].join(" · ");
  dato("Capacitaciones: " + encabezadoDe("Capacitaciones"));
  dato("Sellos: " + encabezadoDe("Sellos"));
  comprobar(encabezadoDe("Capacitaciones") === "Cursante · Capacitación · Emisión · Expiración", "Capacitaciones trae sus columnas");
  comprobar(encabezadoDe("Sellos") === "Empresa · Tipo · Emisión · Expiración", "Sellos trae sus columnas");
  await pagina.setInputFiles("#archivo", rutaPlantilla);
  await pagina.waitForFunction(
    () => !document.getElementById("validacion").hidden && document.getElementById("resumen").textContent.includes("2 hojas"),
    null,
    { timeout: 15000 },
  );
  const resumenPlantilla = await pagina.$eval("#resumen", (nodo) => nodo.textContent.trim());
  comprobar(resumenPlantilla === "2 hojas · 0 certificados", "la planilla vacía se lee: " + resumenPlantilla);
  await captura("a-plantilla");

  await abrirLibro(rutas.dosHojas);
  const resumenA = await pagina.$eval("#resumen", (nodo) => nodo.textContent.trim());
  dato("Resumen: " + resumenA);
  comprobar(resumenA.includes("2 hojas · 3 certificados"), "la revisión cuenta dos hojas y tres filas");
  comprobar(resumenA.includes("1 ya cargada"), "la fila sembrada figura como ya cargada");
  const capA = await filasDe(tarjetaRevision("Capacitaciones"));
  comprobar(capA.length === 2, "Capacitaciones lista sus dos filas");
  comprobar(capA[0].includes("Ya cargada") && capA[0].includes(semilla.codigo), "la primera fila muestra el código ya cargado");
  comprobar(capA[1].includes("Lista") && !capA[1].includes("Ya cargada"), "la segunda fila queda lista para emitir");
  const selA = await filasDe(tarjetaRevision("Sellos"));
  comprobar(selA.length === 1 && selA[0].includes("Lista"), "Sellos lista su fila");
  await captura("a-revision-file");

  paso("B · Emisión contra las copias, con código y QR");
  dato("Botón: " + (await pagina.$eval("#escribir", (nodo) => nodo.textContent + (nodo.disabled ? " (deshabilitado)" : ""))));
  await confirmarEmision();
  await esperarQr(2);
  const filasB = await pagina.locator("#resultados-hojas tbody tr").allInnerTexts();
  const codigosB = codigosDe(filasB);
  for (const codigo of codigosB) {
    const fila = await admin.listar(tablas[codigo.startsWith("CBHE-S-") ? "sello" : "capacitacion"], "codigo,qr_url").then((filas) => filas.find((f) => f.codigo === codigo));
    const imagen = await pagina.$eval("#resultados-hojas img[src='" + fila.qr_url + "']", (nodo) => nodo.naturalWidth).catch(() => 0);
    dato(codigo + " · QR " + (fila.qr_url ?? "sin url") + " · PNG " + imagen + "px");
  }
  comprobar(codigosB.length === 2, "se emitieron dos filas");
  comprobar((await pagina.$$eval("#resultados-hojas img", (imagenes) => imagenes.filter((i) => i.naturalWidth > 0).length)) === 2, "los dos QR se ven");
  dato("Resumen: " + (await pagina.$eval("#resumen-resultado", (nodo) => nodo.textContent.trim())));
  await captura("b-emision-qr");

  paso("C · Una hoja con una fila inválida informa el error y la otra escribe");
  await abrirLibro(rutas.hojaInvalida);
  dato("Resumen: " + (await pagina.$eval("#resumen", (nodo) => nodo.textContent.trim())));
  const selC = await filasDe(tarjetaRevision("Sellos"));
  comprobar(selC.some((fila) => fila.includes("Con problemas") && fila.includes("Falta empresa")), "la fila sin empresa informa el motivo");
  comprobar((await pagina.$eval("#resumen", (nodo) => nodo.textContent)).includes("1 con problemas"), "el resumen cuenta la fila con problemas");
  await captura("c-hoja-invalida");
  await confirmarEmision();
  await esperarQr(2);
  const filasC = await pagina.locator("#resultados-hojas tbody tr").allInnerTexts();
  const codigosC = codigosDe(filasC);
  comprobar(codigosC.length === 2, "las dos filas válidas se emitieron");
  comprobar(!filasC.some((fila) => fila.includes("Falta empresa")), "la fila inválida no se emitió");
  dato("Resumen: " + (await pagina.$eval("#resumen-resultado", (nodo) => nodo.textContent.trim())));
  comprobar((await admin.listar(tablas.sello, "codigo")).length === inicial.sello + 2, "Sellos escribió su fila válida");
  await captura("c-resultado");

  paso("D · Una fila ya cargada se marca y no se emite; el interruptor la incluye");
  await abrirLibro(rutas.dosHojas);
  const resumenD = await pagina.$eval("#resumen", (nodo) => nodo.textContent.trim());
  dato("Resumen: " + resumenD);
  comprobar(resumenD.includes("3 ya cargadas"), "las tres filas quedan marcadas como ya cargadas");
  comprobar((await pagina.$eval("#escribir", (nodo) => nodo.disabled)) && (await pagina.$eval("#escribir", (nodo) => nodo.textContent)) === "Nada para emitir", "el botón no ofrece emitir nada");
  comprobar((await filasDe(tarjetaRevision("Capacitaciones"))).every((fila) => fila.includes("Ya cargada")), "Capacitaciones marca sus dos filas");
  await captura("d-duplicadas");
  await pagina.click("#incluir");
  await esperar(150);
  comprobar((await pagina.$eval("#escribir", (nodo) => nodo.textContent)) === "Emitir 3 QR", "al incluir, el botón pasa a tres");
  comprobar((await filasDe(tarjetaRevision("Sellos")))[0].includes("se incluirá"), "la fila incluida lo anuncia");
  await captura("d-duplicadas-incluir");
  await pagina.click("#incluir");
  await esperar(150);

  paso("E · Una hoja que falla no impide la otra y el reintento escribe solo lo pendiente");
  await abrirLibro(rutas.reintento);
  let fallarSello = true;
  const patronFuncion = "**/functions/v1/emitir-planilla";
  await pagina.route(patronFuncion, async (ruta) => {
    const peticion = ruta.request();
    if (peticion.method() === "POST" && fallarSello) {
      const cuerpo = JSON.parse(peticion.postData() ?? "{}");
      if (cuerpo.tabla === "sello") {
        fallarSello = false;
        await ruta.fulfill({
          status: 503,
          headers: { "access-control-allow-origin": "null", "content-type": "application/json" },
          body: JSON.stringify({ error: "Falla inyectada por la prueba" }),
        });
        return;
      }
    }
    await ruta.continue();
  });
  await confirmarEmision();
  await esperarQr(1);
  const filasE = await pagina.locator("#resultados-hojas tbody tr").allInnerTexts();
  const codigosE = codigosDe(filasE);
  dato("Resumen: " + (await pagina.$eval("#resumen-resultado", (nodo) => nodo.textContent.trim())));
  comprobar(codigosE.length === 1 && codigosE[0].startsWith("CBHE-C-"), "Capacitaciones escribió su fila");
  comprobar(filasE.some((fila) => fila.includes("No se pudo escribir") && fila.includes("HTTP 503")), "Sellos informa el error de su hoja");
  comprobar((await pagina.locator("#resultados-hojas .alerta").innerText()).includes("La hoja no se escribió"), "la hoja fallida muestra el aviso");
  const antes = {
    capacitacion: (await admin.listar(tablas.capacitacion, "codigo")).length,
    sello: (await admin.listar(tablas.sello, "codigo")).length,
  };
  dato("Filas antes del reintento: capacitacion " + antes.capacitacion + " · sello " + antes.sello);
  await captura("e-hoja-fallida");
  await pagina.unroute(patronFuncion);

  const tarjetaSello = pagina.locator("#resultados-hojas .hoja").filter({ hasText: "Sellos" });
  await tarjetaSello.getByRole("button", { name: /Reintentar/ }).click();
  await esperar(500);
  await pagina.waitForFunction(
    () => {
      const panel = document.getElementById("resultado");
      return panel.getAttribute("aria-busy") === "false";
    },
    null,
    { timeout: 120000 },
  );
  await esperarQr(2);
  const despues = {
    capacitacion: (await admin.listar(tablas.capacitacion, "codigo")).length,
    sello: (await admin.listar(tablas.sello, "codigo")).length,
  };
  dato("Filas después del reintento: capacitacion " + despues.capacitacion + " · sello " + despues.sello);
  comprobar(despues.capacitacion === antes.capacitacion, "el reintento no repite la hoja ya emitida");
  comprobar(despues.sello === antes.sello + 1, "el reintento escribe solo la fila pendiente");
  comprobar((await pagina.locator("#resultados-hojas tbody tr").allInnerTexts()).every((fila) => !fila.includes("No se pudo escribir")), "no quedan filas con error");
  dato("Resumen: " + (await pagina.$eval("#resumen-resultado", (nodo) => nodo.textContent.trim())));
  await captura("e-reintento");

  paso("F · Limpieza de las filas de prueba");
  const borradas = await limpiarCopias();
  dato("Borradas: " + tablas.capacitacion + " " + borradas.capacitacion + " · " + tablas.sello + " " + borradas.sello);

  const quedan = {
    capacitacion: (await admin.listar(tablas.capacitacion, "codigo")).length,
    sello: (await admin.listar(tablas.sello, "codigo")).length,
  };
  dato(tablas.capacitacion + ": " + quedan.capacitacion + " filas · " + tablas.sello + ": " + quedan.sello + " filas");
  comprobar(quedan.capacitacion === inicial.capacitacion && quedan.sello === inicial.sello, "las copias quedan como estaban");

  paso("Resumen de la aceptación");
  for (const linea of [
    "a) revisión de un libro de dos hojas desde file:// · a-revision-file.png",
    "b) emisión con código y QR · b-emision-qr.png",
    "c) hoja con fila inválida y la otra escribe · c-hoja-invalida.png · c-resultado.png",
    "d) duplicadas marcadas e interruptor para incluirlas · d-duplicadas.png · d-duplicadas-incluir.png",
    "e) hoja fallida y reintento solo de lo pendiente · e-hoja-fallida.png · e-reintento.png",
    "f) copias vacías · " + tablas.capacitacion + " " + quedan.capacitacion + " · " + tablas.sello + " " + quedan.sello,
  ]) {
    console.log("   " + linea);
  }
  if (erroresDePagina.length > 0) throw new Error("La página lanzó errores: " + erroresDePagina.join(" | "));
} finally {
  await limpiarCopias();
  await navegador.close();
}

rmSync(TRABAJO, { recursive: true, force: true });