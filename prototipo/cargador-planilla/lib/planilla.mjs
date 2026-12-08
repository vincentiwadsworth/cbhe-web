import * as XLSX from "xlsx";
import { aDDMMYYYY, convertirFecha } from "./fechas.mjs";
import { COLUMNAS_DEL_SISTEMA, TABLAS, campoParaEncabezado, normalizarEncabezado } from "./tablas.mjs";

const MAX_LARGO_TEXTO = 300;

export function leerPlanilla(buffer, tabla) {
  const definicion = TABLAS[tabla];
  if (!definicion) throw new Error('Tabla desconocida: "' + tabla + '"');

  const libro = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const hoja = libro.Sheets[libro.SheetNames[0]];
  if (!hoja || !hoja["!ref"]) return { error: "El archivo no tiene datos en la primera hoja." };

  const usa1904 = Boolean(libro.Workbook?.WBProps?.date1904);
  const crudo = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: null, blankrows: true });
  if (crudo.length === 0) return { error: "La hoja está vacía." };

  const encabezados = crudo[0];
  const columnas = [];
  const desconocidas = [];
  const delSistema = [];

  encabezados.forEach((texto, indice) => {
    if (texto === null || String(texto).trim() === "") return;
    const clave = normalizarEncabezado(texto);
    if (COLUMNAS_DEL_SISTEMA.includes(clave)) {
      delSistema.push(clave);
      return;
    }
    const campo = campoParaEncabezado(tabla, texto);
    if (campo) columnas.push({ indice, campo });
    else desconocidas.push(String(texto).trim());
  });

  const faltantes = definicion.campos.filter((campo) => campo.obligatorio && !columnas.some((c) => c.campo.nombre === campo.nombre));
  if (faltantes.length > 0) {
    return {
      error: "Faltan columnas obligatorias para " + definicion.etiqueta + ": " + faltantes.map((c) => c.nombre).join(", "),
    };
  }

  const avisos = [];
  if (delSistema.length > 0) avisos.push("Se ignoran las columnas que completa la base: " + delSistema.join(", ") + ".");
  if (desconocidas.length > 0) avisos.push("Columnas sin usar: " + desconocidas.join(", ") + ".");

  const filas = [];
  const vistos = new Map();

  for (let i = 1; i < crudo.length; i++) {
    const celdas = crudo[i];
    if (!celdas || celdas.every((valor) => valor === null || String(valor).trim() === "")) continue;

    const numero = i + 1;
    const datos = {};
    const problemas = [];
    const fechas = {};

    for (const { indice, campo } of columnas) {
      const valor = celdas[indice] ?? null;
      if (campo.tipo === "fecha") {
        const conversion = convertirFecha(valor, usa1904);
        if (!conversion.ok) {
          if (campo.obligatorio || valor !== null) problemas.push({ campo: campo.nombre, mensaje: conversion.motivo });
          continue;
        }
        fechas[campo.nombre] = conversion.fecha;
        datos[campo.nombre] = conversion.valor;
        continue;
      }
      const texto = valor === null ? "" : String(valor).trim();
      if (texto === "") {
        if (campo.obligatorio) problemas.push({ campo: campo.nombre, mensaje: "vacío" });
        continue;
      }
      if (texto.length > MAX_LARGO_TEXTO) problemas.push({ campo: campo.nombre, mensaje: "más de " + MAX_LARGO_TEXTO + " caracteres" });
      datos[campo.nombre] = texto;
    }

    if (fechas.fecha_emision && fechas.fecha_expiracion && fechas.fecha_expiracion < fechas.fecha_emision) {
      problemas.push({ campo: "fecha_expiracion", mensaje: "anterior a la emisión (" + aDDMMYYYY(fechas.fecha_emision) + ")" });
    }

    if (problemas.length === 0) {
      // Solo cuentan como duplicadas las filas completas con la misma clave de negocio y la misma emisión.
      const clave = JSON.stringify(datos);
      if (vistos.has(clave)) problemas.push({ campo: "(fila)", mensaje: "duplicada de la fila " + vistos.get(clave) });
      else vistos.set(clave, numero);
    }

    filas.push({ numero, datos, problemas });
  }

  if (filas.length === 0) return { error: "No hay filas con datos debajo del encabezado." };

  return {
    tabla,
    usa1904,
    filas,
    avisos,
    validas: filas.filter((f) => f.problemas.length === 0).length,
    conProblemas: filas.filter((f) => f.problemas.length > 0).length,
  };
}
