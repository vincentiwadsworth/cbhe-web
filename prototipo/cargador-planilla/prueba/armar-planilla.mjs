import * as XLSX from "xlsx";
import { serialDesdeFecha } from "../lib/fechas.mjs";

// Un libro con las dos hojas del contrato. Capacitaciones trae una fila que ya está en la base (mismo nombre con mayúsculas, acentos y espacios distintos) y Sellos una fila sin empresa. La fila válida de Capacitaciones es la que se cae con la falla forzada y se recupera con el reintento.
const capacitaciones = [
  ["cursante_nombre", "nombre_capacitacion", "fecha_emision", "fecha_expiracion"],
  ["Prototípo   Prueba 000", "Uso de extintores", serialDesdeFecha(new Date(2026, 2, 15)), null],
  ["PROTOTIPO PRUEBA 002", "Primeros auxilios", "15/04/2026", null],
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
