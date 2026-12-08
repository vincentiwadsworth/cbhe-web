import * as XLSX from "xlsx";
import { serialDesdeFecha } from "../lib/fechas.mjs";

// Tres filas: dos válidas y una con fecha imposible. La primera trae la fecha como serial de Excel y la segunda como texto dd/mm/aaaa, para probar los dos caminos.
const filas = [
  ["cursante_nombre", "nombre_capacitacion", "fecha_emision", "fecha_expiracion"],
  ["PROTOTIPO PRUEBA 001", "Uso de extintores", serialDesdeFecha(new Date(2026, 2, 15)), serialDesdeFecha(new Date(2028, 2, 15))],
  ["PROTOTIPO PRUEBA 002", "Primeros auxilios", "15/04/2026", null],
  ["PROTOTIPO PRUEBA 003", "Trabajo en alturas", "2026-02-30", null],
];

const hoja = XLSX.utils.aoa_to_sheet(filas);
const libro = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(libro, hoja, "Planilla");
const destino = process.argv[2] ?? "planilla-prueba.xlsx";
XLSX.writeFile(libro, destino);
console.log("Planilla de prueba: " + destino);
