export const TABLAS = {
  capacitacion: {
    etiqueta: "Capacitación",
    prefijo: "CBHE-C-",
    campos: [
      { nombre: "cursante_nombre", etiqueta: "Cursante", tipo: "texto", obligatorio: true, alias: ["cursante", "nombre_cursante", "nombre_del_cursante", "alumno"] },
      { nombre: "nombre_capacitacion", etiqueta: "Capacitación", tipo: "texto", obligatorio: false, alias: ["capacitacion", "curso", "nombre_del_curso", "nombre_capacitacion"] },
      { nombre: "fecha_emision", etiqueta: "Emisión", tipo: "fecha", obligatorio: true, alias: ["emision", "fecha_de_emision", "fecha"] },
      { nombre: "fecha_expiracion", etiqueta: "Expiración", tipo: "fecha", obligatorio: false, alias: ["expiracion", "vencimiento", "fecha_de_vencimiento", "fecha_vencimiento", "fecha_expiracion"] },
    ],
  },
  sello: {
    etiqueta: "Sello",
    prefijo: "CBHE-S-",
    campos: [
      { nombre: "empresa_nombre", etiqueta: "Empresa", tipo: "texto", obligatorio: true, alias: ["empresa", "nombre_empresa", "razon_social"] },
      { nombre: "tipo_certificado", etiqueta: "Tipo", tipo: "texto", obligatorio: false, alias: ["tipo", "tipo_de_certificado", "tipo_certificado"], valorPorDefectoEnBase: "Sello CBHE" },
      { nombre: "fecha_emision", etiqueta: "Emisión", tipo: "fecha", obligatorio: true, alias: ["emision", "fecha_de_emision", "fecha"] },
      { nombre: "fecha_expiracion", etiqueta: "Expiración", tipo: "fecha", obligatorio: false, alias: ["expiracion", "vencimiento", "fecha_de_vencimiento", "fecha_vencimiento", "fecha_expiracion"] },
    ],
  },
};

// Columnas que completa la base. Se ignoran si el Excel las trae: mandarlas con null sobrescribe el trabajo de los triggers.
export const COLUMNAS_DEL_SISTEMA = ["id", "codigo", "created_at", "qr_url"];

export function normalizarEncabezado(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function campoParaEncabezado(tabla, encabezado) {
  const clave = normalizarEncabezado(encabezado);
  return TABLAS[tabla].campos.find((campo) => campo.nombre === clave || campo.alias.includes(clave)) ?? null;
}
