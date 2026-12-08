import ExcelJS from "exceljs";
import { HOJAS } from "./tablas.mjs";

const FORMATO_FECHA = "dd/mm/yyyy";
const ANCHO_TEXTO = 34;
const ANCHO_FECHA = 14;

// El formato de fecha va en la columna, no en celdas vacías: Excel lo aplica a lo que el operador escriba y la planilla no gana filas fantasma.
export async function crearPlantilla() {
  const libro = new ExcelJS.Workbook();

  for (const clave of Object.keys(HOJAS)) {
    const definicion = HOJAS[clave];
    const hoja = libro.addWorksheet(definicion.hoja);
    hoja.addRow(definicion.campos.map((campo) => campo.nombre));

    definicion.campos.forEach((campo, indice) => {
      const columna = hoja.getColumn(indice + 1);
      columna.width = campo.tipo === "fecha" ? ANCHO_FECHA : ANCHO_TEXTO;
      if (campo.tipo === "fecha") columna.numFmt = FORMATO_FECHA;
    });
  }

  return Buffer.from(await libro.xlsx.writeBuffer());
}
