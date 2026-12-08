import * as XLSX from "xlsx";
import { serialDesdeFecha } from "../lib/fechas.mjs";

// Un libro con las dos hojas del contrato. Una fila inválida en cada una: fecha imposible en Capacitaciones y empresa vacía en Sellos.
const capacitaciones = [
  ["cursante_nombre", "nombre_capacitacion", "fecha_emision", "fecha_expiracion"],
  ["PROTOTIPO PRUEBA 001", "Uso de extintores", serialDesdeFecha(new Date(2026, 2, 15)), serialDesdeFecha(new Date(2028, 2, 15))],
  ["PROTOTIPO PRUEBA 002", "Primeros auxilios", "15/04/2026", null],
  ["PROTOTIPO PRUEBA 003", "Trabajo en alturas", "2026-02-30", null],
];

const sellos = [
  ["empresa_nombre", "tipo_certificado", "fecha_emision", "fecha_expiracion"],
  ["PROTOTIPO EMPRESA 001", "Sello CBHE", serialDesdeFecha(new Date(2026, 4, 10)), null],
  [null, "Sello CBHE", "2026-06-01", null],
];

const libro = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(capacitaciones), "Capacitaciones");
XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(sellos), "Sellos");
const destino = process.argv[2] ?? "planilla-prueba.xlsx";
XLSX.writeFile(libro, destino);
console.log("Planilla de prueba: " + destino);
