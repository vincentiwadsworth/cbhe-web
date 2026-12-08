const estado = { tabla: "capacitacion", planilla: null, resultados: [], verificacion: null };

const $ = (id) => document.getElementById(id);
const nodo = (etiqueta, texto, clase) => {
  const elemento = document.createElement(etiqueta);
  if (texto !== undefined) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
};

async function salud() {
  try {
    const datos = await (await fetch("/api/salud")).json();
    estado.verificacion = datos.verificacion;
    $("salud").textContent = datos.supabase
      ? "Credenciales presentes. Escribe contra Supabase con la clave secreta desde el servidor local."
      : "Faltan credenciales en .env: " + datos.faltantes.join(", ");
    $("salud").classList.toggle("mal", !datos.supabase);
  } catch {
    $("salud").textContent = "No responde el servidor local.";
    $("salud").classList.add("mal");
  }
}

function tablaSeleccionada() {
  const elegida = document.querySelector('input[name="tabla"]:checked');
  return elegida ? elegida.value : "capacitacion";
}

function describirFila(datos) {
  return Object.entries(datos).map(([clave, valor]) => clave + ": " + valor).join(" · ");
}

function mostrarMensaje(texto, esError) {
  $("mensaje").hidden = false;
  $("mensaje").textContent = texto;
  $("mensaje").classList.toggle("mal", Boolean(esError));
}

function pintarValidacion(planilla) {
  const cuerpo = $("tabla-filas").querySelector("tbody");
  cuerpo.replaceChildren();
  $("avisos").replaceChildren();

  for (const aviso of planilla.avisos ?? []) $("avisos").append(nodo("p", aviso, "aviso"));

  for (const fila of planilla.filas) {
    const tr = nodo("tr");
    tr.append(nodo("td", String(fila.numero)));
    tr.append(nodo("td", describirFila(fila.datos)));
    const celda = nodo("td");
    if (fila.problemas.length === 0) {
      celda.append(nodo("span", "OK", "ok"));
    } else {
      celda.append(nodo("span", "No se escribe", "mal-etiqueta"));
      for (const problema of fila.problemas) celda.append(nodo("div", problema.campo + ": " + problema.mensaje, "problema"));
    }
    tr.append(celda);
    cuerpo.append(tr);
  }

  $("resumen").textContent = planilla.filas.length + " filas: " + planilla.validas + " listas para escribir, " + planilla.conProblemas + " con problemas.";
  $("crudo").textContent = JSON.stringify(planilla, null, 2);
  $("escribir").textContent = planilla.validas === 0 ? "No hay filas válidas para escribir" : "Escribir " + planilla.validas + " fila(s) en " + planilla.tabla;
  $("escribir").disabled = planilla.validas === 0;
  $("validacion").hidden = false;
  $("resultado").hidden = true;
}

async function cargarArchivo(archivo) {
  estado.tabla = tablaSeleccionada();
  estado.planilla = null;
  estado.resultados = [];
  mostrarMensaje("Leyendo " + archivo.name + " …", false);
  try {
    const respuesta = await fetch("/api/planilla?tabla=" + encodeURIComponent(estado.tabla), {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: archivo,
    });
    const planilla = await respuesta.json();
    if (planilla.error) {
      $("validacion").hidden = true;
      mostrarMensaje(planilla.error, true);
      return;
    }
    estado.planilla = planilla;
    $("mensaje").hidden = true;
    pintarValidacion(planilla);
  } catch (error) {
    mostrarMensaje("No se pudo leer el archivo: " + error.message, true);
  }
}

async function escribir() {
  if (!estado.planilla) return;
  const validas = estado.planilla.filas.filter((fila) => fila.problemas.length === 0);
  $("escribir").disabled = true;
  $("resultado").hidden = false;
  const cuerpo = $("tabla-resultado").querySelector("tbody");
  cuerpo.replaceChildren();
  estado.resultados = [];

  for (const fila of validas) {
    const tr = nodo("tr");
    tr.append(nodo("td", String(fila.numero)));
    const celdaCodigo = nodo("td", "escribiendo…");
    const celdaQr = nodo("td", "—");
    const celdaVerificacion = nodo("td", "—");
    tr.append(celdaCodigo, celdaQr, celdaVerificacion);
    cuerpo.append(tr);

    try {
      const respuesta = await fetch("/api/escribir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabla: estado.planilla.tabla, fila: fila.datos }),
      });
      const insertada = await respuesta.json();
      if (insertada.error) throw new Error(insertada.error);
      celdaCodigo.textContent = insertada.codigo;
      estado.resultados.push({ numero: fila.numero, ...insertada, celdaQr, celdaVerificacion });
      if (estado.verificacion) {
        const enlace = document.createElement("a");
        enlace.href = estado.verificacion.replace(/\/$/, "") + "/certificados/?c=" + encodeURIComponent(insertada.codigo);
        enlace.target = "_blank";
        enlace.rel = "noreferrer";
        enlace.textContent = "abrir";
        celdaVerificacion.append(enlace);
      }
      celdaQr.textContent = "generando QR…";
    } catch (error) {
      celdaCodigo.textContent = "ERROR";
      celdaCodigo.className = "mal-etiqueta";
      const celda = tr.children[2];
      celda.textContent = error.message;
      $("resumen-resultado").textContent = "Se cortó en la fila " + fila.numero + ": " + error.message;
      $("crudo-resultado").textContent = JSON.stringify(estado.resultados, null, 2);
      $("escribir").disabled = false;
      return;
    }
  }

  $("resumen-resultado").textContent = "Escritas " + estado.resultados.length + " fila(s). Esperando el QR (lo genera la base ~5 s después del INSERT)…";
  $("crudo-resultado").textContent = JSON.stringify(estado.resultados, null, 2);
  await esperarQr();
}

async function esperarQr() {
  if (estado.resultados.length === 0) return;
  for (let intento = 0; intento < 15; intento++) {
    await new Promise((resolver) => setTimeout(resolver, 2000));
    const respuesta = await fetch("/api/estado", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tabla: estado.planilla.tabla, ids: estado.resultados.map((r) => r.id) }),
    });
    const { filas } = await respuesta.json();
    if (!filas) continue;
    for (const actual of filas) {
      const resultado = estado.resultados.find((r) => r.id === actual.id);
      if (!resultado) continue;
      resultado.qr_url = actual.qr_url;
      if (actual.qr_url) {
        resultado.celdaQr.replaceChildren();
        const enlace = document.createElement("a");
        enlace.href = actual.qr_url;
        enlace.target = "_blank";
        enlace.rel = "noreferrer";
        const imagen = document.createElement("img");
        imagen.src = actual.qr_url;
        imagen.alt = "QR de " + actual.codigo;
        imagen.width = 96;
        enlace.append(imagen);
        resultado.celdaQr.append(enlace);
      }
    }
    $("crudo-resultado").textContent = JSON.stringify(estado.resultados, null, 2);
    if (estado.resultados.every((r) => r.qr_url)) {
      $("resumen-resultado").textContent = "Listo: " + estado.resultados.length + " fila(s) escritas con código y QR.";
      $("escribir").disabled = false;
      return;
    }
  }
  $("resumen-resultado").textContent = "Las filas se escribieron, pero el QR no apareció en 30 s. Se puede reintentar desde el Dashboard.";
  $("escribir").disabled = false;
}

const zona = $("zona");
$("archivo").addEventListener("change", (evento) => {
  const archivo = evento.target.files?.[0];
  if (archivo) cargarArchivo(archivo);
});
for (const nombre of ["dragenter", "dragover"]) {
  zona.addEventListener(nombre, (evento) => {
    evento.preventDefault();
    zona.classList.add("activa");
  });
}
for (const nombre of ["dragleave", "drop"]) {
  zona.addEventListener(nombre, (evento) => {
    evento.preventDefault();
    zona.classList.remove("activa");
  });
}
zona.addEventListener("drop", (evento) => {
  const archivo = evento.dataTransfer?.files?.[0];
  if (archivo) cargarArchivo(archivo);
});
zona.addEventListener("click", () => $("archivo").click());
zona.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" || evento.key === " ") $("archivo").click();
});
$("escribir").addEventListener("click", escribir);
document.querySelectorAll('input[name="tabla"]').forEach((radio) => radio.addEventListener("change", () => {
  estado.planilla = null;
  $("validacion").hidden = true;
  $("resultado").hidden = true;
  $("mensaje").hidden = true;
}));

salud();
