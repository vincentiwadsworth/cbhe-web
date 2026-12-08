import * as XLSX from "xlsx";
import { aDDMMYYYY, convertirFecha } from "./fechas.mjs";
import { COLUMNAS_DEL_SISTEMA, HOJAS, campoParaEncabezado, normalizarEncabezado, tablaFisica } from "./tablas.mjs";

const MAX_LARGO_TEXTO = 300;

export function leerLibro(buffer) {
  const libro = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const usa1904 = Boolean(libro.Workbook?.WBProps?.date1904);
  const hojas = [];

  for (const clave of Object.keys(HOJAS)) {
    const buscada = normalizarEncabezado(HOJAS[clave].hoja);
    const nombre = libro.SheetNames.find((candidata) => normalizarEncabezado(candidata) === buscada);
    if (!nombre) continue;
    hojas.push(leerHoja(libro, nombre, clave, usa1904));
  }

  if (hojas.length === 0) return { error: "Faltan las hojas Capacitaciones y Sellos." };
  return { hojas };
}

function leerHoja(libro, nombreHoja, clave, usa1904) {
  const definicion = HOJAS[clave];
  const base = { clave, etiqueta: definicion.etiqueta, hoja: nombreHoja, tabla: tablaFisica(clave), filas: [], avisos: [], validas: 0, conProblemas: 0 };

  const hoja = libro.Sheets[nombreHoja];
  if (!hoja || !hoja["!ref"]) return { ...base, error: "Hoja vacía." };

  const crudo = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: null, blankrows: true });
  if (crudo.length === 0) return { ...base, error: "Hoja vacía." };

  const columnas = [];
  const ignoradas = [];
  crudo[0].forEach((texto, indice) => {
    if (texto === null || texto === undefined || String(texto).trim() === "") return;
    const claveColumna = normalizarEncabezado(texto);
    if (COLUMNAS_DEL_SISTEMA.includes(claveColumna)) {
      ignoradas.push(claveColumna);
      return;
    }
    const campo = campoParaEncabezado(clave, texto);
    if (campo) columnas.push({ indice, campo });
    else ignoradas.push(String(texto).trim());
  });

  const faltantes = definicion.campos.filter((campo) => campo.obligatorio && !columnas.some((columna) => columna.campo.nombre === campo.nombre));
  if (faltantes.length > 0) {
    return { ...base, error: "Falta la columna " + faltantes.map((campo) => campo.nombre).join(", ") + "." };
  }

  const avisos = [];
  if (ignoradas.length > 0) avisos.push("Ignoradas: " + ignoradas.join(", "));

  const filas = [];
  const vistos = new Map();

  for (let i = 1; i < crudo.length; i++) {
    const celdas = crudo[i];
    const vacia = !celdas || celdas.every((valor) => valor === null || valor === undefined || String(valor).trim() === "");
    if (vacia) continue;

    const numero = i + 1;
    const datos = {};
    const problemas = [];
    const fechas = {};

    for (const { indice, campo } of columnas) {
      const valor = celdas[indice] ?? null;
      if (campo.tipo === "fecha") {
        const conversion = convertirFecha(valor, usa1904);
        if (!conversion.ok) {
          if (campo.obligatorio || (valor !== null && valor !== undefined && String(valor).trim() !== "")) problemas.push(campo.nombre + " " + conversion.motivo);
          continue;
        }
        fechas[campo.nombre] = conversion.fecha;
        datos[campo.nombre] = conversion.valor;
        continue;
      }
      const texto = valor === null || valor === undefined ? "" : String(valor).trim();
      if (texto === "") {
        if (campo.obligatorio) problemas.push(campo.nombre + " vacío");
        continue;
      }
      if (texto.length > MAX_LARGO_TEXTO) problemas.push(campo.nombre + " supera " + MAX_LARGO_TEXTO + " caracteres");
      datos[campo.nombre] = texto;
    }

    if (fechas.fecha_emision && fechas.fecha_expiracion && fechas.fecha_expiracion < fechas.fecha_emision) {
      problemas.push("fecha_expiracion anterior a " + aDDMMYYYY(fechas.fecha_emision));
    }

    if (problemas.length === 0) {
      const firma = JSON.stringify(datos);
      if (vistos.has(firma)) problemas.push("duplicada de la fila " + vistos.get(firma));
      else vistos.set(firma, numero);
    }

    filas.push({ numero, datos, problemas });
  }

  return {
    ...base,
    filas,
    avisos,
    validas: filas.filter((fila) => fila.problemas.length === 0).length,
    conProblemas: filas.filter((fila) => fila.problemas.length > 0).length,
  };
}
