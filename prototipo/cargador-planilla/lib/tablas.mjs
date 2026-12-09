export const HOJAS = {
  capacitaciones: {
    hoja: "Capacitaciones",
    etiqueta: "Capacitaciones",
    variableTabla: "TABLA_CAPACITACION",
    tablaPorDefecto: "capacitacion",
    claveDuplicado: ["cursante_nombre", "nombre_capacitacion", "fecha_emision"],
    campos: [
      { nombre: "cursante_nombre", etiqueta: "Cursante", tipo: "texto", obligatorio: true, alias: ["cursante", "nombre_cursante", "nombre_del_cursante", "alumno"] },
      { nombre: "nombre_capacitacion", etiqueta: "Capacitación", tipo: "texto", obligatorio: false, alias: ["capacitacion", "curso", "nombre_del_curso"] },
      { nombre: "fecha_emision", etiqueta: "Emisión", tipo: "fecha", obligatorio: true, alias: ["emision", "fecha_de_emision", "fecha"] },
      { nombre: "fecha_expiracion", etiqueta: "Expiración", tipo: "fecha", obligatorio: false, alias: ["expiracion", "vencimiento", "fecha_de_vencimiento", "fecha_vencimiento"] },
    ],
  },
  sellos: {
    hoja: "Sellos",
    etiqueta: "Sellos",
    variableTabla: "TABLA_SELLO",
    tablaPorDefecto: "sello",
    claveDuplicado: ["empresa_nombre", "tipo_certificado", "fecha_emision"],
    valoresPorDefecto: { tipo_certificado: "Sello CBHE" },
    campos: [
      { nombre: "empresa_nombre", etiqueta: "Empresa", tipo: "texto", obligatorio: true, alias: ["empresa", "nombre_empresa", "razon_social"] },
      { nombre: "tipo_certificado", etiqueta: "Tipo", tipo: "texto", obligatorio: false, alias: ["tipo", "tipo_de_certificado"] },
      { nombre: "fecha_emision", etiqueta: "Emisión", tipo: "fecha", obligatorio: true, alias: ["emision", "fecha_de_emision", "fecha"] },
      { nombre: "fecha_expiracion", etiqueta: "Expiración", tipo: "fecha", obligatorio: false, alias: ["expiracion", "vencimiento", "fecha_de_vencimiento", "fecha_vencimiento"] },
    ],
  },
};

export const COLUMNAS_DEL_SISTEMA = ["id", "codigo", "created_at", "qr_url"];

export function tablaFisica(claveHoja) {
  const hoja = HOJAS[claveHoja];
  if (!hoja) throw new Error('Hoja desconocida: "' + claveHoja + '"');
  const configurada = process.env[hoja.variableTabla];
  return configurada && configurada.trim() !== "" ? configurada.trim() : hoja.tablaPorDefecto;
}

export function tablasPermitidas() {
  return new Set(Object.keys(HOJAS).map((clave) => tablaFisica(clave)));
}

export function normalizarEncabezado(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function campoParaEncabezado(claveHoja, encabezado) {
  const clave = normalizarEncabezado(encabezado);
  return HOJAS[claveHoja].campos.find((campo) => campo.nombre === clave || campo.alias.includes(clave)) ?? null;
}
