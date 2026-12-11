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

  const conEjemplo = armarLibro({
    Capacitaciones: [
      ENCABEZADO_CAPACITACIONES,
      ["Cursante de ejemplo", "Capacitación de ejemplo", "10/12/2026", null],
      [cap("SIETE"), "Inducción", "2026-11-01", null],
    ],
    Sellos: [ENCABEZADO_SELLOS],
  });

  const vencida = armarLibro({
    Capacitaciones: [ENCABEZADO_CAPACITACIONES, [cap("SEIS"), "Trabajo en altura", "2025-01-10", "2025-12-31"]],
    Sellos: [ENCABEZADO_SELLOS],
  });

  const rutas = {
    dosHojas: join(LIBROS, "dos-hojas.xlsx"),
    hojaInvalida: join(LIBROS, "hoja-invalida.xlsx"),
    reintento: join(LIBROS, "reintento.xlsx"),
    zip: join(LIBROS, "zip.xlsx"),
    vencida: join(LIBROS, "vencida.xlsx"),
    conEjemplo: join(LIBROS, "con-ejemplo.xlsx"),
  };
  writeFileSync(rutas.dosHojas, dosHojas);
  writeFileSync(rutas.hojaInvalida, hojaInvalida);
  writeFileSync(rutas.reintento, reintento);
  writeFileSync(rutas.zip, zip);
  writeFileSync(rutas.vencida, vencida);
  writeFileSync(rutas.conEjemplo, conEjemplo);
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

async function esperarQrDe(tabla, codigo) {
  for (let intento = 0; intento < 30; intento++) {
    const filas = await admin.listar(tabla, "codigo,qr_url");
    const encontrada = filas.find((fila) => fila.codigo === codigo);
    if (encontrada?.qr_url) return encontrada;
    await esperar(1000);
  }
  throw new Error("El QR de " + codigo + " no se generó.");
}

const semillaConQr = await esperarQrDe(tablas.capacitacion, semilla.codigo);
dato("QR de la fila ya emitida: " + semillaConQr.qr_url);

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
      const zona = document.getElementById("zona");
      const leyendo = zona && zona.classList.contains("leyendo");
      const cargado = libro && !libro.hidden && !leyendo && document.getElementById("archivo-nombre").textContent === archivo;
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
  paso("A · La copia de la verificación viaja sin pedidos de red");
  const copia = readFileSync(join(SOLO_HTML, "cargador-planilla.html"), "utf8").match(/<script type="text\/plain" id="replica-web">([\s\S]*?)<\/script>/)[1];
  comprobar(!/<script\b/i.test(copia), "la copia no trae scripts");
  comprobar(!/<link\b/i.test(copia), "la copia no trae hojas externas");
  comprobar(!/src="https?:/i.test(copia), "la copia no pide imágenes por red");
  comprobar(!/url\(https?:/i.test(copia), "la copia no pide archivos por red");
  comprobar(/url\(data:font\/woff2;base64,/.test(copia), "la copia lleva las fuentes embebidas");

  paso("A · La pantalla se abre con file:// y el botón espera una planilla válida");
  comprobar(readdirSync(SOLO_HTML).length === 1, "la carpeta de apertura tiene solo el HTML");
  await pagina.goto(pathToFileURL(join(SOLO_HTML, "cargador-planilla.html")).href, { waitUntil: "load" });
  await pagina.waitForFunction(() => document.getElementById("mensaje").hidden || !document.getElementById("reintentar-conexion").hidden, null, { timeout: 30000 });
  dato("Origen: " + (await pagina.evaluate(() => location.protocol + "//" + location.host)));
  comprobar(!(await pagina.getByRole("alert").isVisible()), "la pantalla abre sin mensaje de error");
  comprobar(await pagina.getByText("Arrastra la planilla .xlsx").isVisible(), "la zona de carga está a la vista");

  comprobar((await pagina.textContent("h1")).trim() === "Generador de QR para verificación de certificados CBHE", "el título nombra el generador de QR");
  const inicio = await textoPagina();
  const pasosDeLaPlanilla = ["Descarga la plantilla.", "Llena una fila por certificado.", "Guarda el archivo y cierra Excel.", "Vuelve a esta pantalla y carga el archivo aquí."];
  comprobar(pasosDeLaPlanilla.every((texto) => inicio.includes(texto)), "los cuatro pasos de la plantilla se leen en la pantalla");
  comprobar(/plantilla para generar los QR/i.test(inicio), "el bloque dice para qué sirve la plantilla");
  comprobar(!/Soltá|Elegí|Columnas por hoja/i.test(inicio), "la pantalla no usa voseo ni el rótulo viejo");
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
  const filasDeLaHoja = (nombre) => XLSX.utils.sheet_to_json(plantilla.Sheets[nombre], { header: 1, blankrows: false });
  const ejemploCap = filasDeLaHoja("Capacitaciones")[1] ?? [];
  const ejemploSello = filasDeLaHoja("Sellos")[1] ?? [];
  comprobar(filasDeLaHoja("Capacitaciones").length === 2 && ejemploCap[0] === "Cursante de ejemplo", "Capacitaciones trae su fila de ejemplo");
  comprobar(filasDeLaHoja("Sellos").length === 2 && ejemploSello[0] === "Empresa de ejemplo", "Sellos trae su fila de ejemplo");
  const partesPlantilla = leerZip(readFileSync(rutaPlantilla));
  const xmlDe = (nombre) => partesPlantilla.find((parte) => parte.nombre === nombre)?.datos.toString("utf8") ?? "";
  comprobar(/showGridLines="0"/.test(xmlDe("xl/worksheets/sheet1.xml")) && /showGridLines="0"/.test(xmlDe("xl/worksheets/sheet2.xml")), "la plantilla viaja sin líneas de grilla");
  comprobar(/<b\/>/.test(xmlDe("xl/styles.xml")), "la plantilla lleva la fuente en negrita");
  comprobar(/<c r="A1" s="1"/.test(xmlDe("xl/worksheets/sheet1.xml")), "la fila de encabezados usa esa negrita");

  await elegirLibro(rutaPlantilla);
  dato("Línea: " + (await textoLinea()));
  comprobar((await textoLinea()) === "2 hojas · 0 filas · 2 de ejemplo", "la plantilla trae una fila de ejemplo por hoja y no cuenta como fila");
  comprobar(await pagina.$eval("#escribir", (nodo) => nodo.disabled), "sin filas para emitir el botón sigue deshabilitado");
  const filasPlantilla = filasDeDatos(await textoTabla());
  comprobar(filasPlantilla.length === 2 && filasPlantilla.every((fila) => fila.includes("Ejemplo")), "la tabla marca las dos filas de ejemplo");
  comprobar(await pagina.$eval("#nota-demo", (nodo) => nodo.hidden), "sin QR no aparece la nota de demostración");
  await captura("a-plantilla");

  paso("B · Dos hojas, fila inválida y fila ya cargada en la misma tabla");
  await elegirLibro(rutas.dosHojas);
  const lineaB = await textoLinea();
  dato("Línea: " + lineaB);
  comprobar(lineaB.includes("2 hojas") && lineaB.includes("3 filas"), "la línea cuenta dos hojas y tres filas");
  const filasB = await textoTabla();
  comprobar(filasB.filter((fila) => ROTULOS.includes(fila)).join(",") === "Capacitaciones,Sellos", "cada hoja agrupa sus filas con su rótulo visible");
  const datosB = filasDeDatos(filasB);
  comprobar(datosB.length === 3, "la tabla lista las tres filas de datos");
  comprobar(datosB.some((fila) => fila.includes(semilla.codigo)), "la fila ya emitida muestra su código");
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
  comprobar(filasC.some((fila) => fila.includes(semilla.codigo)), "la fila ya emitida conserva su código");
  const anchoSemilla = await pagina.$eval("#tabla-marco img[src='" + semillaConQr.qr_url + "']", (nodo) => nodo.naturalWidth).catch(() => 0);
  comprobar(anchoSemilla > 0, "la fila ya emitida muestra su QR sin reemitir");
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
  comprobar((await pagina.$eval("#nota-demo", (nodo) => (nodo.hidden ? "" : nodo.textContent.trim()))) === "Las páginas de verificación son demostraciones de cómo se verá la verificación real en la web de la CBHE.", "la nota explica que las verificaciones son demostraciones");
  await captura("c-emision");

  paso("C · La fila emitida abre la web de verificación en otra pestaña");
  const filaCapacitacion = emitidasC.find((fila) => fila.includes("CBHE-C-"));
  const codigoCapacitacion = (filaCapacitacion.match(/CBHE-C-[A-Za-z0-9]+/) ?? [])[0];
  const enlacesReplica = pagina.locator(".qr-enlace");
  const codigoSello = codigosC.find((codigo) => codigo.startsWith("CBHE-S-"));
  comprobar((await enlacesReplica.count()) === 3, "las tres filas ofrecen el enlace a la verificación");
  comprobar((await enlacesReplica.first().innerText()).trim() === "Ver la web de verificación", "el enlace se lee en la fila");

  const abrirVerificacion = async (enlace) => {
    const [pestana] = await Promise.all([
      pagina.waitForEvent("popup", { timeout: 20000 }),
      enlace.click(),
    ]);
    await pestana.waitForSelector("#cert-found", { state: "visible", timeout: 20000 });
    return pestana;
  };
  const enlaceDe = (codigo) => pagina.locator("tr", { hasText: codigo }).locator(".qr-enlace").first();
  const lee = async (pestana, selector) => (await pestana.locator(selector).innerText()).trim();

  const pestana = await abrirVerificacion(enlaceDe(codigoCapacitacion));
  comprobar((await lee(pestana, "#cert-estado-title")) === "Certificado Verificado", "la réplica muestra el certificado verificado");
  comprobar((await lee(pestana, "#cert-estado-desc")) === "Este certificado está vigente.", "la réplica usa el texto del sitio");
  comprobar((await lee(pestana, "#cert-chip")).toUpperCase() === "DEMOSTRACIÓN", "la réplica marca la credencial como demostración");
  comprobar((await lee(pestana, "#cert-codigo")) === codigoCapacitacion, "la réplica muestra el código emitido");
  comprobar((await lee(pestana, "#cert-label-primary")).toUpperCase() === "CURSANTE", "la réplica rotula el cursante");
  comprobar((await lee(pestana, "#cert-label-secondary")).toUpperCase() === "CAPACITACIÓN", "la réplica rotula la capacitación");
  comprobar((await lee(pestana, "#cert-primary")).toUpperCase().includes("CARGADOR PRUEBA"), "la réplica trae el nombre de la planilla");
  comprobar((await lee(pestana, "#cert-emision")) === "15 de abril de 2026", "la réplica trae la fecha de emisión de la fila");
  comprobar((await lee(pestana, "#cert-secondary")) === "Primeros auxilios", "la réplica trae la capacitación de la fila");
  const familia = await pestana.locator("body").evaluate((nodo) => getComputedStyle(nodo).fontFamily);
  comprobar(familia.includes("Inter"), "la réplica conserva la tipografía del sitio");
  const caras = await pestana.locator("body").evaluate(() => [...document.fonts].filter((cara) => cara.family === "Inter" && cara.status === "loaded").length);
  comprobar(caras >= 4, "la tipografía del sitio viaja cargada dentro del archivo (" + caras + " caras)");
  comprobar(((await pestana.locator("#cert-qr-img").getAttribute("src")) ?? "").startsWith("data:image/png"), "la réplica lleva el QR embebido, sin pedirlo por red");
  comprobar(await pestana.getByRole("img", { name: /Cámara Boliviana/ }).first().isVisible(), "la réplica muestra el encabezado del sitio");
  await esperar(250);
  await pestana.screenshot({ path: join(CAPTURAS, "c-replica.png") });
  dato("Captura: herramientas/prueba/capturas/c-replica.png");
  await pestana.setViewportSize({ width: 390, height: 844 });
  await esperar(300);
  const angosta = await pestana.locator("#cert-estado-title").evaluate((nodo) => ({
    texto: nodo.innerText.trim(),
    recortado: nodo.scrollWidth > nodo.clientWidth + 1,
  }));
  comprobar(angosta.texto === "Certificado Verificado" && !angosta.recortado, "en ventana angosta el estado no se recorta");
  await pestana.screenshot({ path: join(CAPTURAS, "c-replica-angosta.png") });
  dato("Captura: herramientas/prueba/capturas/c-replica-angosta.png");
  await pestana.close();
  comprobar(await pagina.locator("#tabla-marco").isVisible(), "el generador sigue abierto al cerrar la pestaña");

  await pagina.setViewportSize({ width: 390, height: 844 });
  await esperar(300);
  await pagina.screenshot({ path: join(CAPTURAS, "c-tabla-angosta.png") });
  dato("Captura: herramientas/prueba/capturas/c-tabla-angosta.png");
  await pagina.setViewportSize({ width: 1280, height: 900 });

  const pestanaQr = await abrirVerificacion(pagina.locator("tr", { hasText: codigoCapacitacion }).locator(".qr-boton").first());
  comprobar((await lee(pestanaQr, "#cert-codigo")) === codigoCapacitacion, "la miniatura del QR abre la misma página");
  await pestanaQr.close();

  const pestanaSello = await abrirVerificacion(enlaceDe(codigoSello));
  comprobar((await lee(pestanaSello, "#cert-label-primary")).toUpperCase() === "EMPRESA", "la réplica del sello rotula la empresa");
  comprobar((await lee(pestanaSello, "#cert-label-secondary")).toUpperCase() === "TIPO DE CERTIFICADO", "la réplica del sello rotula el tipo");
  comprobar((await lee(pestanaSello, "#cert-primary")).toUpperCase().includes("EMPRESA PRUEBA"), "la réplica del sello trae la empresa de la planilla");
  await pestanaSello.close();

  paso("C · Volver a cargar la misma planilla muestra los QR ya emitidos");
  await elegirLibro(rutas.dosHojas);
  const repetidas = filasDeDatos(await textoTabla());
  dato("Línea: " + (await textoLinea()));
  comprobar(codigosDe(repetidas).length === 3, "las tres filas muestran su código");
  comprobar(!/Ya cargada/i.test(repetidas.join(" ")), "no aparece el chip que explicaba la duplicada");
  comprobar(await pagina.$eval("#escribir", (nodo) => nodo.disabled), "no se reemite nada");
  comprobar(await pagina.locator("#zip").isVisible(), "el ZIP queda disponible con los QR existentes");
  comprobar((await pagina.locator(".qr-enlace").count()) === 3, "las tres filas abren la verificación");
  await captura("c-repetidas");

  paso("C · Una fila vencida muestra el certificado vencido");
  await elegirLibro(rutas.vencida);
  comprobar((await pagina.$eval("#escribir", (nodo) => nodo.textContent.trim())) === "Emitir 1 QR", "la planilla vencida ofrece su única fila");
  await emitir();
  await esperarQr(1);
  const pestanaVencida = await abrirVerificacion(pagina.locator(".qr-enlace").first());
  comprobar((await lee(pestanaVencida, "#cert-estado-title")) === "Certificado Vencido", "la réplica informa el certificado vencido");
  comprobar((await lee(pestanaVencida, "#cert-estado-desc")) === "Este certificado expiró.", "la réplica explica el vencimiento");
  comprobar((await lee(pestanaVencida, "#cert-expiracion-value")).length > 0, "la réplica muestra la fecha de expiración");
  await esperar(250);
  await pestanaVencida.screenshot({ path: join(CAPTURAS, "c-replica-vencida.png") });
  dato("Captura: herramientas/prueba/capturas/c-replica-vencida.png");
  await pestanaVencida.close();

  paso("C · La fila de ejemplo convive con una fila real y no se emite");
  await elegirLibro(rutas.conEjemplo);
  comprobar((await textoLinea()) === "2 hojas · 1 fila · 1 de ejemplo", "la línea cuenta una fila real y una de ejemplo");
  comprobar((await pagina.$eval("#escribir", (nodo) => nodo.textContent.trim())) === "Emitir 1 QR", "sólo la fila real cuenta para emitir");
  await emitir();
  await esperarQr(1);
  const filasConEjemplo = filasDeDatos(await textoTabla());
  comprobar(filasConEjemplo.some((fila) => fila.includes("Ejemplo")), "la fila de ejemplo sigue marcada después de emitir");
  const codigosConEjemplo = codigosDe(filasConEjemplo);
  comprobar(codigosConEjemplo.length === 1, "se emitió sólo la fila real");
  comprobar((filasConEjemplo.find((fila) => fila.includes("Emitida")) ?? "").includes("CARGADOR PRUEBA"), "el código emitido es el de la fila real");
  await captura("c-ejemplo");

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
    "c) emisión con código y QR, la web de verificación en otra pestaña, la misma planilla recargada con sus QR y la fila vencida · c-emision.png · c-replica.png · c-replica-angosta.png · c-tabla-angosta.png · c-repetidas.png · c-replica-vencida.png",
    "d) fila inválida con su causa y el resto emitido · d-invalida.png · d-resultado.png",
    "e) hoja fallida y reintento solo de lo pendiente · e-fallida.png · e-reintento.png",
    "f) ZIP con un PNG por fila, nombres por persona o empresa, curso largo recortado y colisiones · f-resultado-zip.png",
    "g) sin filas de la prueba en las copias · " + tablas.capacitacion + " " + quedan.capacitacion + " · " + tablas.sello + " " + quedan.sello,
  ]) {
    console.log("   " + linea);
  }
  if (erroresDePagina.length > 0) throw new Error("La página lanzó errores: " + erroresDePagina.join(" | "));
} finally {
  await limpiarCopias();
  await navegador.close();
}

rmSync(TRABAJO, { recursive: true, force: true });
