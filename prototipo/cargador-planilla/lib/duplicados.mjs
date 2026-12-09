import { HOJAS } from "./tablas.mjs";

export function normalizar(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function valorEfectivo(claveHoja, campo, datos) {
  const valor = datos[campo];
  if (valor !== null && valor !== undefined && String(valor).trim() !== "") return valor;
  return HOJAS[claveHoja].valoresPorDefecto?.[campo] ?? "";
}

export function claveDeFila(claveHoja, datos) {
  return HOJAS[claveHoja].claveDuplicado.map((campo) => normalizar(valorEfectivo(claveHoja, campo, datos))).join("|");
}

// Marca con el código ya cargado las filas cuya clave coincide con una fila existente.
export function marcarDuplicados(hoja, existentes) {
  const porClave = new Map();
  for (const fila of existentes) {
    const clave = claveDeFila(hoja.clave, fila);
    if (!porClave.has(clave)) porClave.set(clave, fila.codigo);
  }

  let duplicadas = 0;
  for (const fila of hoja.filas) {
    if (fila.problemas.length > 0) continue;
    const codigo = porClave.get(claveDeFila(hoja.clave, fila.datos));
    fila.duplicado = codigo ? { codigo } : null;
    if (codigo) duplicadas += 1;
  }
  hoja.duplicadas = duplicadas;
  return hoja;
}
