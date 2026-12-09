// Aceptación del cargador: arma los libros, abre el HTML desde una carpeta vacía con file:// y recorre la pantalla.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { REPO, HERRAMIENTA, leerEnv, verificarEnv, armarLibro, serialDesdeFecha, crearAdmin, cargarSheetJS, leerZip } from "./libreria.mjs";

const CAPTURAS = join(import.meta.dirname, "capturas");
const RAIZ_TEMPORAL = join(process.env.TEMP, "cargador-planilla-prueba");
const ID = randomUUID().slice(0, 8);
const TRABAJO = join(RAIZ_TEMPORAL, ID);
const SOLO_HTML = join(TRABAJO, "solo-html");
const LIBROS = join(TRABAJO, "libros");
const SUFIJO = randomUUID().slice(0, 6).toUpperCase();

const ENCABEZADO_CAPACITACIONES = ["cursante_nombre", "nombre_capacitacion", "fecha_emision", "fecha_expiracion"];
const ENCABEZADO_SELLOS = ["empresa_nombre", "tipo_certificado", "fecha_emision", "fecha_expiracion"];
const CURSO_LARGO = "Prevención de riesgos en trabajos en altura y espacios confinados";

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

  const largoCursante = "CURSANTE ZIP " + SUFIJO + " " + "A".repeat(64);
  const zip = armarLibro({
    Capacitaciones: [
      ENCABEZADO_CAPACITACIONES,
      ["CURSANTE ZIP " + SUFIJO + " UNO", "Uso de extintores", "2026-10-01", null],
      [largoCursante + " UNO", "Curso largo", "2026-10-03", null],
      [largoCursante + " DOS", "Curso largo", "2026-10-03", null],
      ["CURSANTE ZIP " + SUFIJO + " CINCO", CURSO_LARGO, "2026-10-05", null],
    ],
    Sellos: [
      ENCABEZADO_SELLOS,
      ["EMPRESA ZIP " + SUFIJO + " UNO", "Sello CBHE", "2026-10-02", null],
      ["ZIP:Empresa Ñandú/" + SUFIJO + "*?", 'Sello "Especial"', "2026-10-04", null],
    ],
  });

  const rutas = {
    dosHojas: join(LIBROS, "dos-hojas.xlsx"),
    hojaInvalida: join(LIBROS, "hoja-invalida.xlsx"),
    reintento: join(LIBROS, "reintento.xlsx"),
    zip: join(LIBROS, "zip.xlsx"),
  };
  writeFileSync(rutas.dosHojas, dosHojas);
  writeFileSync(rutas.hojaInvalida, hojaInvalida);
  writeFileSync(rutas.reintento, reintento);
  writeFileSync(rutas.zip, zip);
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

const textoPagina = () => pagina.evaluate(() => document.body.innerText.replace(/\s+/g, " ").trim());
const textoTabla = () =>
  pagina.$$eval("#tabla-marco tbody tr", (filas) => filas.map((fila) => fila.innerText.replace(/\s+/g, " ").trim()));
const ROTULOS = ["Capacitaciones", "Sellos"];
const filasDeDatos = (filas) => filas.filter((fila) => !ROTULOS.includes(fila));
const textoLinea = () => pagina.$eval("#linea", (nodo) => nodo.innerText.replace(/\s+/g, " ").trim());

async function elegirLibro(ruta) {
  const nombre = basename(ruta);
  await pagina.setInputFiles("#archivo", ruta);
  await pagina.waitForFunction(
    (archivo) => {
      const libro = document.getElementById("libro");
      const mensaje = document.getElementById("mensaje");
      const cargado = libro && !libro.hidden && document.getElementById("archivo-nombre").textContent === archivo;
      return cargado || (mensaje && !mensaje.hidden);
    },
    nombre,
    { timeout: 30000 },
  );
  const mensaje = await pagina.$eval("#mensaje", (nodo) => (nodo.hidden ? "" : nodo.innerText.trim()));
  if (mensaje !== "") throw new Error("La herramienta no leyó el libro: " + mensaje);
  await pagina.waitForFunction(() => document.getElementById("linea").innerText.trim() !== "", null, { timeout: 10000 });
}

async function emitir() {
  const boton = pagina.locator("#escribir");
  if (await boton.isDisabled()) throw new Error("El botón de emitir está deshabilitado.");
  await boton.click();
  await pagina.waitForFunction(
    () => document.getElementById("tarjeta").getAttribute("aria-busy") === "false",
    null,
    { timeout: 180000 },
  );
}

async function esperarQr(cantidad) {
  if (cantidad === 0) return;
  await pagina.waitForFunction(
    (esperadas) => {
      const imagenes = [...document.querySelectorAll("#tabla-marco img")];
      return imagenes.length >= esperadas && imagenes.every((imagen) => imagen.complete && imagen.naturalWidth > 0);
    },
    cantidad,
    { timeout: 90000 },
  );
}

const codigosDe = (textos) => [...new Set(textos.flatMap((texto) => texto.match(/CBHE-[CS]-[A-Za-z0-9]+/g) ?? []))];

try {
  paso("A · La pantalla se abre con file:// y el botón espera una planilla válida");
  comprobar(readdirSync(SOLO_HTML).length === 1, "la carpeta de apertura tiene solo el HTML");
  await pagina.goto(pathToFileURL(join(SOLO_HTML, "cargador-planilla.html")).href, { waitUntil: "load" });
  await pagina.waitForFunction(() => document.getElementById("mensaje").hidden || !document.getElementById("reintentar-conexion").hidden, null, { timeout: 30000 });
  dato("Origen: " + (await pagina.evaluate(() => location.protocol + "//" + location.host)));
  comprobar(!(await pagina.getByRole("alert").isVisible()), "la pantalla abre sin mensaje de error");
  comprobar(await pagina.getByText("Soltá la planilla .xlsx").isVisible(), "la zona de carga está a la vista");

  comprobar((await pagina.textContent("h1")).trim() === "Generador de QR para verificación de certificados CBHE", "el título nombra el generador de QR");
  comprobar((await pagina.locator(".banda-texto").innerText()).trim() === "Versión de prueba: estos QR no verifican en el sitio", "la banda de prueba se lee al abrir");
  const inicio = await textoPagina();
  comprobar(inicio.toUpperCase().includes("COLUMNAS POR HOJA"), "el contrato del archivo vive dentro de la zona");
  comprobar(inicio.includes("Cursante* · Capacitación · Emisión* · Expiración") && inicio.includes("Empresa* · Tipo · Emisión* · Expiración"), "las columnas esperadas se leen en la zona");
  comprobar(await pagina.getByRole("button", { name: "Descargar plantilla" }).isVisible(), "la plantilla se descarga desde la zona");
  const botonInicial = await pagina.$eval("#escribir", (nodo) => ({ texto: nodo.textContent.trim(), deshabilitado: nodo.disabled }));
  comprobar(botonInicial.deshabilitado && botonInicial.texto === "Emitir QR", "el botón primario está deshabilitado hasta que la planilla sea válida");
  comprobar(!/capacitacion_test|sello_test|Comprobando|Base conectada|Carga certificados en la base/.test(inicio), "la pantalla no muestra nombres de tablas ni narra la conexión");
  await captura("a-inicio");

  paso("A · La plantilla descargada trae las dos hojas");
  const [descarga] = await Promise.all([pagina.waitForEvent("download"), pagina.getByRole("button", { name: "Descargar plantilla" }).click()]);
  const rutaPlantilla = join(LIBROS, "plantilla-descargada.xlsx");
  await descarga.saveAs(rutaPlantilla);
  const XLSX = cargarSheetJS();
  const plantilla = XLSX.read(readFileSync(rutaPlantilla), { type: "buffer" });
  comprobar(plantilla.SheetNames.join(",") === "Capacitaciones,Sellos", "trae las hojas Capacitaciones y Sellos");
  const encabezadoDe = (nombre) => XLSX.utils.sheet_to_json(plantilla.Sheets[nombre], { header: 1 })[0].join(" · ");
  comprobar(encabezadoDe("Capacitaciones") === "Cursante · Capacitación · Emisión · Expiración", "Capacitaciones trae sus columnas");
  comprobar(encabezadoDe("Sellos") === "Empresa · Tipo · Emisión · Expiración", "Sellos trae sus columnas");

  await elegirLibro(rutaPlantilla);
  dato("Línea: " + (await textoLinea()));
  comprobar((await textoLinea()) === "2 hojas · 0 filas", "la planilla vacía se cuenta en la línea");
  comprobar(await pagina.$eval("#escribir", (nodo) => nodo.disabled), "sin filas el botón sigue deshabilitado");
  comprobar((await textoTabla())[0].includes("Las hojas no tienen filas."), "la tabla vacía lo dice");
  await captura("a-plantilla");

  paso("B · Dos hojas, fila inválida y fila ya cargada en la misma tabla");
  await elegirLibro(rutas.dosHojas);
  const lineaB = await textoLinea();
  dato("Línea: " + lineaB);
  comprobar(lineaB.includes("2 hojas") && lineaB.includes("3 filas"), "la línea cuenta dos hojas y tres filas");
  comprobar(lineaB.includes("1 ya cargada"), "la fila sembrada figura como ya cargada");
  const filasB = await textoTabla();
  comprobar(filasB.filter((fila) => ROTULOS.includes(fila)).join(",") === "Capacitaciones,Sellos", "cada hoja agrupa sus filas con su rótulo visible");
  const datosB = filasDeDatos(filasB);
  comprobar(datosB.length === 3, "la tabla lista las tres filas de datos");
  comprobar(datosB.some((fila) => fila.includes("Ya cargada") && fila.includes(semilla.codigo)), "la fila ya cargada muestra su código");
  comprobar(datosB.filter((fila) => fila.includes("Lista")).length === 2, "las otras dos quedan listas para emitir");
  comprobar((await pagina.$eval("#escribir", (nodo) => nodo.textContent.trim())) === "Emitir 2 QR", "el botón ofrece los dos QR pendientes");
  await captura("b-revision");

  paso("C · La misma tabla pasa a resultado con código y QR");
  await emitir();
  await esperarQr(2);
  const filasC = filasDeDatos(await textoTabla());
  const emitidasC = filasC.filter((fila) => fila.includes("Emitida"));
  const codigosC = codigosDe(emitidasC);
  comprobar(emitidasC.length === 2 && codigosC.length === 2, "se emitieron dos filas");
  comprobar(filasC.some((fila) => fila.includes("Ya cargada") && fila.includes(semilla.codigo)), "la fila ya cargada sigue marcada y no se reescribió");
  for (const fila of emitidasC) {
    const codigo = (fila.match(/CBHE-[CS]-[A-Za-z0-9]+/) ?? [])[0];
    comprobar(Boolean(codigo) && fila.split(codigo).length - 1 === 1, "la fila emitida de " + codigo + " muestra su código una sola vez");
  }
  comprobar((await pagina.$$eval("#tabla-marco thead th", (th) => th.map((t) => t.textContent.trim()))).join(",") === "Fila,Cursante o empresa,Capacitación o tipo,Emisión,Expiración,Resultado,QR", "la tabla de resultado conserva las columnas y suma QR");
  for (const codigo of codigosC) {
    const tabla = tablas[codigo.startsWith("CBHE-S-") ? "sello" : "capacitacion"];
    const fila = await admin.listar(tabla, "codigo,qr_url").then((filas) => filas.find((f) => f.codigo === codigo));
    comprobar(Boolean(fila && fila.qr_url), "la base publicó el QR de " + codigo);
    const ancho = await pagina.$eval("#tabla-marco img[src='" + fila.qr_url + "']", (nodo) => nodo.naturalWidth).catch(() => 0);
    dato(codigo + " · QR " + (fila?.qr_url ?? "sin url") + " · PNG " + ancho + "px");
    comprobar(ancho > 0, "el QR de " + codigo + " se ve en su fila");
  }
  comprobar((await textoLinea()).includes("2 emitidas") && (await textoLinea()).includes("2 QR listos"), "la línea informa dos emitidas y sus QR");
  comprobar((await pagina.locator(".banda-texto").innerText()).trim() === "Versión de prueba: estos QR no verifican en el sitio", "la banda de prueba sigue visible en el resultado");
  await captura("c-emision");

  paso("D · Una fila inválida informa el motivo y las demás se emiten");
  await elegirLibro(rutas.hojaInvalida);
  const lineaD = await textoLinea();
  dato("Línea: " + lineaD);
  comprobar(lineaD.includes("1 con problemas: Falta empresa"), "la línea resume la causa con su conteo");
  const filasD = filasDeDatos(await textoTabla());
  comprobar(filasD.some((fila) => fila.includes("Con problemas") && fila.includes("Falta empresa")), "la fila sin empresa informa el motivo");
  comprobar((await pagina.$eval("#escribir", (nodo) => nodo.textContent.trim())) === "Emitir 2 QR", "solo las filas válidas cuentan para emitir");
  await captura("d-invalida");
  await emitir();
  await esperarQr(2);
  const filasD2 = filasDeDatos(await textoTabla());
  comprobar(codigosDe(filasD2).length === 2, "las dos filas válidas se emitieron");
  comprobar(filasD2.some((fila) => fila.includes("Con problemas") && !/CBHE-/.test(fila)), "la fila inválida no se emitió");
  dato("Línea: " + (await textoLinea()));
  comprobar((await admin.listar(tablas.sello, "codigo")).length === inicial.sello + 2, "Sellos escribió sus filas válidas");
  await captura("d-resultado");

  paso("E · Una hoja que falla no impide la otra y el reintento escribe solo lo pendiente");
  await elegirLibro(rutas.reintento);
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
  await emitir();
  await esperarQr(1);
  const filasE = filasDeDatos(await textoTabla());
  const codigosE = codigosDe(filasE);
  dato("Línea: " + (await textoLinea()));
  comprobar(codigosE.length === 1 && codigosE[0].startsWith("CBHE-C-"), "Capacitaciones escribió su fila");
  comprobar(filasE.some((fila) => fila.includes("Con error") && fila.includes("HTTP 503")), "Sellos informa el error de su fila");
  comprobar(await pagina.getByRole("button", { name: "Reintentar 1" }).isVisible(), "el reintento se ofrece para la fila pendiente");
  const antes = {
    capacitacion: (await admin.listar(tablas.capacitacion, "codigo")).length,
    sello: (await admin.listar(tablas.sello, "codigo")).length,
  };
  dato("Filas antes del reintento: capacitacion " + antes.capacitacion + " · sello " + antes.sello);
  await captura("e-fallida");
  await pagina.unroute(patronFuncion);

  await pagina.getByRole("button", { name: "Reintentar 1" }).click();
  await pagina.waitForFunction(
    () => document.getElementById("tarjeta").getAttribute("aria-busy") === "false",
    null,
    { timeout: 180000 },
  );
  await esperarQr(2);
  const despues = {
    capacitacion: (await admin.listar(tablas.capacitacion, "codigo")).length,
    sello: (await admin.listar(tablas.sello, "codigo")).length,
  };
  dato("Filas después del reintento: capacitacion " + despues.capacitacion + " · sello " + despues.sello);
  comprobar(despues.capacitacion === antes.capacitacion, "el reintento no repite la hoja ya emitida");
  comprobar(despues.sello === antes.sello + 1, "el reintento escribe solo la fila pendiente");
  comprobar(filasDeDatos(await textoTabla()).every((fila) => !fila.includes("Con error")), "no quedan filas con error");
  dato("Línea: " + (await textoLinea()));
  await captura("e-reintento");

  paso("F · El ZIP baja un PNG por fila emitida con su nombre");
  await elegirLibro(rutas.zip);
  comprobar((await pagina.$eval("#escribir", (nodo) => nodo.textContent.trim())) === "Emitir 6 QR", "la planilla del ZIP cuenta seis filas por emitir");
  await emitir();
  await esperarQr(6);
  comprobar(filasDeDatos(await textoTabla()).filter((fila) => fila.includes("Emitida")).length === 6, "las seis filas se emitieron");
  const botonZip = pagina.getByRole("button", { name: "Descargar QR (ZIP)" });
  comprobar(await botonZip.isVisible(), "el botón del ZIP aparece con las filas emitidas");
  await captura("f-resultado-zip");
  const [descargaZip] = await Promise.all([pagina.waitForEvent("download"), botonZip.click()]);
  comprobar(descargaZip.suggestedFilename() === "qr-certificados.zip", "el ZIP baja con su nombre");
  const rutaZip = join(LIBROS, "qr.zip");
  await descargaZip.saveAs(rutaZip);
  const entradas = leerZip(readFileSync(rutaZip));
  const nombres = entradas.map((entrada) => entrada.nombre);
  dato("Nombres: " + nombres.join(" · "));
  const bases = nombres.map((nombre) => nombre.replace(/ \(\d+\)\.png$/, "").replace(/\.png$/, ""));
  comprobar(bases.every((base) => base.length <= 60), "el nombre base de cada entrada no supera los 60 caracteres");
  comprobar(entradas.length === 6, "el ZIP trae un PNG por fila emitida");
  const firmaPng = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  comprobar(entradas.every((entrada) => entrada.datos.subarray(0, 4).equals(firmaPng)), "cada entrada es un PNG");
  comprobar(nombres.includes("CURSANTE ZIP " + SUFIJO + " UNO - Uso de extintores - 2026-10-01.png"), "el nombre de la capacitación lleva cursante, curso y fecha");
  comprobar(nombres.includes("EMPRESA ZIP " + SUFIJO + " UNO - Sello CBHE - 2026-10-02.png"), "el nombre del sello lleva empresa, tipo y fecha");
  const nombreCurso = nombres.find((nombre) => nombre.startsWith("CURSANTE ZIP " + SUFIJO + " CINCO - ")) ?? "";
  const baseCurso = nombreCurso.endsWith(".png") ? nombreCurso.slice(0, -4) : nombreCurso;
  comprobar(nombreCurso !== "" && baseCurso.length <= 60, "el PNG del curso largo se descarga con un nombre base de hasta 60 caracteres");
  comprobar(baseCurso.includes("CURSANTE ZIP " + SUFIJO + " CINCO"), "el nombre del curso largo conserva el cursante");
  comprobar(baseCurso.includes("Prevención de"), "el nombre del curso largo conserva un tramo del curso");
  comprobar(baseCurso.includes("2026-10-05"), "el nombre del curso largo conserva la fecha");
  const colision = nombres.filter((nombre) => nombre.startsWith("CURSANTE ZIP " + SUFIJO + " A"));
  const basesLargas = colision.map((nombre) => nombre.replace(/ \(\d+\)\.png$/, "").replace(/\.png$/, ""));
  comprobar(basesLargas.length === 2 && basesLargas.every((base) => base.includes("2026-10-03") && base.includes("Curso largo")), "el nombre recortado conserva la fecha y el detalle");
  const tallos = colision.map((nombre) => nombre.replace(/ \(2\)\.png$/, ".png"));
  comprobar(colision.length === 2 && tallos[0] === tallos[1] && colision.some((nombre) => nombre.endsWith(" (2).png")), "dos filas con el mismo nombre generan archivos distintos");
  comprobar(new Set(nombres).size === nombres.length, "no hay dos archivos con el mismo nombre");
  const invalido = nombres.find((nombre) => nombre.includes("Ñandú") && nombre.includes("2026-10-04"));
  comprobar(Boolean(invalido), "el nombre con caracteres inválidos se descarga");
  comprobar(!/[\\/:*?"<>|]/.test(invalido), "el nombre no conserva caracteres inválidos de Windows");
  comprobar(invalido.includes("Empresa") && invalido.includes("Especial"), "el nombre conserva la empresa y el tipo");
  comprobar((await pagina.locator(".banda-texto").innerText()).trim() === "Versión de prueba: estos QR no verifican en el sitio", "la banda de prueba sigue visible con el ZIP");

  paso("G · Limpieza de las filas de prueba");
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
    "a) apertura desde file:// con la zona de carga y el botón deshabilitado · a-inicio.png · a-plantilla.png",
    "b) revisión de dos hojas con una fila ya cargada · b-revision.png",
    "c) emisión con código y QR en la misma tabla · c-emision.png",
    "d) fila inválida con su causa y el resto emitido · d-invalida.png · d-resultado.png",
    "e) hoja fallida y reintento solo de lo pendiente · e-fallida.png · e-reintento.png",
    "f) ZIP con un PNG por fila, nombres por persona o empresa, curso largo recortado y colisiones · f-resultado-zip.png",
    "g) copias vacías · " + tablas.capacitacion + " " + quedan.capacitacion + " · " + tablas.sello + " " + quedan.sello,
  ]) {
    console.log("   " + linea);
  }
  if (erroresDePagina.length > 0) throw new Error("La página lanzó errores: " + erroresDePagina.join(" | "));
} finally {
  await limpiarCopias();
  await navegador.close();
}

rmSync(TRABAJO, { recursive: true, force: true });
