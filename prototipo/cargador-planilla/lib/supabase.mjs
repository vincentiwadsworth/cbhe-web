const TABLAS_VALIDAS = new Set(["capacitacion", "sello"]);
const COLUMNAS_DEL_SISTEMA = new Set(["id", "codigo", "created_at", "qr_url"]);

export function leerEntorno() {
  const url = process.env.VITE_SUPABASE_URL;
  const clave = process.env.SUPABASE_SECRET_KEY;
  const verificacion = process.env.PUBLIC_VERIFICATION_URL;
  const faltantes = [];
  if (!url) faltantes.push("VITE_SUPABASE_URL");
  if (!clave) faltantes.push("SUPABASE_SECRET_KEY");
  return { url, clave, verificacion, faltantes };
}

function cabeceras(clave) {
  return {
    apikey: clave,
    Authorization: "Bearer " + clave,
    "Content-Type": "application/json",
  };
}

export function limpiarFila(fila) {
  const limpia = {};
  for (const [clave, valor] of Object.entries(fila ?? {})) {
    if (COLUMNAS_DEL_SISTEMA.has(clave)) continue;
    if (valor === null || valor === undefined || String(valor).trim() === "") continue;
    limpia[clave] = valor;
  }
  return limpia;
}

export async function insertarFila(entorno, tabla, fila) {
  if (!TABLAS_VALIDAS.has(tabla)) throw new Error('Tabla no permitida: "' + tabla + '"');
  const cuerpo = limpiarFila(fila);
  if (Object.keys(cuerpo).length === 0) throw new Error("La fila no tiene datos para escribir.");

  const respuesta = await fetch(entorno.url + "/rest/v1/" + tabla, {
    method: "POST",
    headers: { ...cabeceras(entorno.clave), Prefer: "return=representation" },
    body: JSON.stringify(cuerpo),
  });
  const texto = await respuesta.text();
  if (!respuesta.ok) throw new Error("Supabase rechazó la fila (" + respuesta.status + "): " + texto);
  const datos = JSON.parse(texto);
  return Array.isArray(datos) ? datos[0] : datos;
}

export async function estadoFilas(entorno, tabla, ids) {
  if (!TABLAS_VALIDAS.has(tabla)) throw new Error('Tabla no permitida: "' + tabla + '"');
  const limpios = ids.filter((id) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id));
  if (limpios.length === 0) return [];
  const consulta = "?select=id,codigo,qr_url&id=in.(" + limpios.join(",") + ")";
  const respuesta = await fetch(entorno.url + "/rest/v1/" + tabla + consulta, { headers: cabeceras(entorno.clave) });
  const texto = await respuesta.text();
  if (!respuesta.ok) throw new Error("Supabase no devolvió el estado (" + respuesta.status + "): " + texto);
  const datos = JSON.parse(texto);
  return Array.isArray(datos) ? datos : [];
}
