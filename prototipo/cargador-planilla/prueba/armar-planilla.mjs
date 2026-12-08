import * as XLSX from "xlsx";
import { serialDesdeFecha } from "../lib/fechas.mjs";

// Un libro con las dos hojas del contrato. Capacitaciones trae una fila que ya está en la base (mismo nombre con mayúsculas, acentos y espacios distintos) y Sellos una fila sin empresa. La fila válida de Capacitaciones es la que se cae con la tabla inexistente y se recupera con el reintento. --solo=capacitaciones|sellos deja una sola hoja. --filas=N reemplaza Capacitaciones por N filas válidas.
const argumentos = process.argv.slice(2);
const destino = argumentos.find((argumento) => !argumento.startsWith("--")) ?? "planilla-prueba.xlsx";
const solo = (argumentos.find((argumento) => argumento.startsWith("--solo=")) ?? "").split("=")[1];
const cantidad = Number((argumentos.find((argumento) => argumento.startsWith("--filas=")) ?? "--filas=0").split("=")[1]);

const encabezadoCapacitaciones = ["cursante_nombre", "nombre_capacitacion", "fecha_emision", "fecha_expiracion"];
const encabezadoSellos = ["empresa_nombre", "tipo_certificado", "fecha_emision", "fecha_expiracion"];

const capacitaciones = [encabezadoCapacitaciones];
const sellos = [encabezadoSellos];

if (cantidad > 0) {
  for (let i = 1; i <= cantidad; i++) {
    const numero = String(100 + i);
    capacitaciones.push(["PROTOTIPO PRUEBA " + numero, "Capacitación de prueba " + i, serialDesdeFecha(new Date(2026, 2, 1 + (i % 28))), null]);
  }
} else {
  capacitaciones.push(["Prototípo   Prueba 000", "Uso de extintores", serialDesdeFecha(new Date(2026, 2, 15)), null]);
  capacitaciones.push(["PROTOTIPO PRUEBA 002", "Primeros auxilios", "15/04/2026", null]);
}

sellos.push(["PROTOTIPO EMPRESA 001", "Sello CBHE", serialDesdeFecha(new Date(2026, 4, 10)), null]);
sellos.push([null, "Sello CBHE", "2026-06-01", null]);

const libro = XLSX.utils.book_new();
if (solo !== "sellos") XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(capacitaciones), "Capacitaciones");
if (solo !== "capacitaciones") XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(sellos), "Sellos");
XLSX.writeFile(libro, destino);
console.log("Planilla de prueba: " + destino);
