import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marcarDuplicados } from "./lib/duplicados.mjs";
import { crearPlantilla } from "./lib/plantilla.mjs";
import { leerLibro } from "./lib/planilla.mjs";
import { estadoFilas, filasExistentes, insertarFila, leerEntorno } from "./lib/supabase.mjs";
import { HOJAS, tablaFisica } from "./lib/tablas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const PUBLICO = join(AQUI, "publico");
const RAIZ_REPO = join(AQUI, "..", "..");
const PUERTO = Number(process.env.PUERTO ?? 4747);
const LIMITE_CUERPO = 20 * 1024 * 1024;

// La clave vive en este proceso y no viaja al navegador: la herramienta corre en la computadora donde está el archivo.
async function cargarEnvDelRepo() {
  const faltantes = ["VITE_SUPABASE_URL", "SUPABASE_SECRET_KEY"].filter((clave) => !process.env[clave]);
  if (faltantes.length === 0) return;
  try {
    const texto = await readFile(join(RAIZ_REPO, ".env"), "utf8");
    for (const linea of texto.split(/\r?\n/)) {
      const limpia = linea.trim();
      if (!limpia || limpia.startsWith("#")) continue;
      const corte = limpia.indexOf("=");
      if (corte === -1) continue;
      const clave = limpia.slice(0, corte).trim();
      let valor = limpia.slice(corte + 1).trim();
      if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) valor = valor.slice(1, -1);
      if (!process.env[clave]) process.env[clave] = valor;
    }
  } catch {
    // Sin .env el servidor arranca y el primer pedido informa qué falta.
  }
}

function responder(res, estado, cuerpo) {
  const texto = typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo);
  const tipo = typeof cuerpo === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8";
  res.writeHead(estado, { "Content-Type": tipo, "Cache-Control": "no-store" });
  res.end(texto);
}

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    const partes = [];
    let total = 0;
    req.on("data", (parte) => {
      total += parte.length;
      if (total > LIMITE_CUERPO) {
        rechazar(new Error("El archivo supera los 20 MB."));
        req.destroy();
        return;
      }
      partes.push(parte);
    });
    req.on("end", () => resolver(Buffer.concat(partes)));
    req.on("error", rechazar);
  });
}

const ESTATICOS = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/estilos.css": ["estilos.css", "text/css; charset=utf-8"],
};

async function servirEstatico(ruta, res) {
  const entrada = ESTATICOS[ruta];
  if (!entrada) return responder(res, 404, "No encontrado");
  try {
    const contenido = await readFile(join(PUBLICO, entrada[0]));
    res.writeHead(200, { "Content-Type": entrada[1], "Cache-Control": "no-store" });
    res.end(contenido);
  } catch {
    responder(res, 500, "Falta " + entrada[0]);
  }
}

function mapaDeTablas() {
  return Object.fromEntries(Object.keys(HOJAS).map((clave) => [clave, tablaFisica(clave)]));
}

const servidor = createServer(async (req, res) => {
  const entorno = leerEntorno();
  const url = new URL(req.url ?? "/", "http://127.0.0.1");

  try {
    if (req.method === "GET" && !url.pathname.startsWith("/api/")) {
      return servirEstatico(url.pathname, res);
    }

    if (req.method === "GET" && url.pathname === "/api/salud") {
      return responder(res, 200, {
        supabase: entorno.faltantes.length === 0,
        faltantes: entorno.faltantes,
        verificacion: entorno.verificacion ?? null,
        tablas: mapaDeTablas(),
      });
    }

    if (req.method === "GET" && url.pathname === "/api/plantilla.xlsx") {
      const plantilla = await crearPlantilla();
      res.writeHead(200, {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="planilla-certificados.xlsx"',
        "Content-Length": plantilla.length,
        "Cache-Control": "no-store",
      });
      return res.end(plantilla);
    }

    if (req.method === "POST" && url.pathname === "/api/planilla") {
      const cuerpo = await leerCuerpo(req);
      if (cuerpo.length === 0) return responder(res, 400, { error: "Sin archivo." });
      const libro = leerLibro(cuerpo);
      if (libro.hojas && entorno.faltantes.length === 0) {
        for (const hoja of libro.hojas) {
          if (hoja.error) continue;
          try {
            const existentes = await filasExistentes(entorno, hoja.tabla, HOJAS[hoja.clave].claveDuplicado);
            marcarDuplicados(hoja, existentes);
          } catch (error) {
            hoja.error = "No se pudieron leer los duplicados: " + (error instanceof Error ? error.message : String(error));
          }
        }
      }
      return responder(res, 200, libro);
    }

    if (req.method === "POST" && url.pathname === "/api/escribir") {
      if (entorno.faltantes.length > 0) return responder(res, 500, { error: "Faltan credenciales: " + entorno.faltantes.join(", ") });
      const { tabla, fila } = JSON.parse((await leerCuerpo(req)).toString("utf8") || "{}");
      // Gancho de prueba: fuerza el próximo INSERT a fallar para ver el corte de una hoja sin tocar la otra.
      const fallasForzadas = Number(process.env.PROTOTIPO_FALLA_ESCRITURA ?? 0);
      if (fallasForzadas > 0) {
        process.env.PROTOTIPO_FALLA_ESCRITURA = String(fallasForzadas - 1);
        throw new Error("falla forzada de escritura (PROTOTIPO_FALLA_ESCRITURA)");
      }
      const insertada = await insertarFila(entorno, tabla, fila);
      return responder(res, 200, { id: insertada.id, codigo: insertada.codigo, qr_url: insertada.qr_url ?? null });
    }

    if (req.method === "POST" && url.pathname === "/api/estado") {
      if (entorno.faltantes.length > 0) return responder(res, 500, { error: "Faltan credenciales: " + entorno.faltantes.join(", ") });
      const { tabla, ids } = JSON.parse((await leerCuerpo(req)).toString("utf8") || "{}");
      return responder(res, 200, { filas: await estadoFilas(entorno, tabla, ids ?? []) });
    }

    return responder(res, 404, "No encontrado");
  } catch (error) {
    return responder(res, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

await cargarEnvDelRepo();
const entorno = leerEntorno();
servidor.listen(PUERTO, "127.0.0.1", () => {
  console.log("Prototipo en http://127.0.0.1:" + PUERTO);
  console.log("Tablas: " + JSON.stringify(mapaDeTablas()));
  console.log(entorno.faltantes.length === 0 ? "Credenciales: OK (" + entorno.url + ")" : "Faltan credenciales: " + entorno.faltantes.join(", "));
});
