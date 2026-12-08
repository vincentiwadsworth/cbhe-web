const estado = { libro: null, resultados: [], verificacion: null };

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
      ? "Supabase: " + Object.values(datos.tablas).join(", ")
      : "Supabase: faltan " + datos.faltantes.join(", ");
    $("salud").classList.toggle("mal", !datos.supabase);
  } catch {
    $("salud").textContent = "Servidor local: sin respuesta";
    $("salud").classList.add("mal");
  }
}

function describirFila(datos) {
  return Object.entries(datos).map(([clave, valor]) => clave + ": " + valor).join(" · ");
}

function mostrarMensaje(texto, esError) {
  $("mensaje").hidden = false;
  $("mensaje").textContent = texto;
  $("mensaje").classList.toggle("mal", Boolean(esError));
}

const filas = (cantidad) => cantidad + (cantidad === 1 ? " fila" : " filas");

function bloqueDeHoja(hoja) {
  const bloque = nodo("div", undefined, "hoja");
  bloque.append(nodo("h3", hoja.etiqueta + " · " + filas(hoja.filas.length)));

  if (hoja.error) {
    bloque.append(nodo("p", hoja.error, "problema"));
    return bloque;
  }

  for (const aviso of hoja.avisos) bloque.append(nodo("p", aviso, "aviso"));

  if (hoja.filas.length === 0) {
    bloque.append(nodo("p", "Sin filas", "aviso"));
    return bloque;
  }

  const tabla = nodo("table");
  const encabezado = nodo("tr");
  for (const titulo of ["Fila", "Datos", "Estado"]) encabezado.append(nodo("th", titulo));
  tabla.append(encabezado);

  for (const fila of hoja.filas) {
    const tr = nodo("tr");
    tr.append(nodo("td", String(fila.numero)));
    tr.append(nodo("td", describirFila(fila.datos)));
    const celda = nodo("td");
    if (fila.problemas.length === 0) {
      celda.append(nodo("span", "OK", "ok"));
    } else {
      for (const problema of fila.problemas) celda.append(nodo("div", problema, "problema"));
    }
    tr.append(celda);
    tabla.append(tr);
  }

  bloque.append(tabla);
  return bloque;
}

function pintarValidacion(libro) {
  const contenedor = $("hojas");
  contenedor.replaceChildren();
  for (const hoja of libro.hojas) contenedor.append(bloqueDeHoja(hoja));

  const listas = libro.hojas.reduce((suma, hoja) => suma + hoja.validas, 0);
  const conProblemas = libro.hojas.reduce((suma, hoja) => suma + hoja.conProblemas, 0);
  $("resumen").textContent = listas + " filas listas" + (conProblemas > 0 ? " · " + conProblemas + " con problemas" : "");
  $("crudo").textContent = JSON.stringify(libro, null, 2);
  $("escribir").textContent = "Escribir " + listas + (listas === 1 ? " fila" : " filas");
  $("escribir").disabled = listas === 0;
  $("validacion").hidden = false;
  $("resultado").hidden = true;
}

async function cargarArchivo(archivo) {
  estado.libro = null;
  estado.resultados = [];
  mostrarMensaje("Leyendo " + archivo.name, false);
  try {
    const respuesta = await fetch("/api/planilla", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: archivo,
    });
    const libro = await respuesta.json();
    if (libro.error) {
      $("validacion").hidden = true;
      mostrarMensaje(libro.error, true);
      return;
    }
    estado.libro = libro;
    $("mensaje").hidden = true;
    pintarValidacion(libro);
  } catch (error) {
    mostrarMensaje("Lectura: " + error.message, true);
  }
}

function bloqueDeResultado(hoja) {
  const bloque = nodo("div", undefined, "hoja");
  bloque.append(nodo("h3", hoja.etiqueta + " · " + filas(hoja.validas)));
  const tabla = nodo("table");
  const encabezado = nodo("tr");
  for (const titulo of ["Fila", "Resultado", "QR", "Verificación"]) encabezado.append(nodo("th", titulo));
  tabla.append(encabezado);
  bloque.append(tabla);
  $("resultados-hojas").append(bloque);
  return tabla;
}

async function escribir() {
  if (!estado.libro) return;
  $("escribir").disabled = true;
  $("resultado").hidden = false;
  $("resultados-hojas").replaceChildren();
  estado.resultados = [];

  for (const hoja of estado.libro.hojas) {
    const validas = hoja.filas.filter((fila) => fila.problemas.length === 0);
    if (hoja.error || validas.length === 0) continue;
    const tabla = bloqueDeResultado(hoja);

    for (const fila of validas) {
      const tr = nodo("tr");
      const celdaResultado = nodo("td", "…");
      const celdaQr = nodo("td", "");
      const celdaVerificacion = nodo("td", "");
      tr.append(nodo("td", String(fila.numero)), celdaResultado, celdaQr, celdaVerificacion);
      tabla.append(tr);

      try {
        const respuesta = await fetch("/api/escribir", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tabla: hoja.tabla, fila: fila.datos }),
        });
        const insertada = await respuesta.json();
        if (insertada.error) throw new Error(insertada.error);
        celdaResultado.textContent = "Escrito · " + insertada.codigo;
        estado.resultados.push({ hoja: hoja.etiqueta, tabla: hoja.tabla, numero: fila.numero, ...insertada, celdaQr, celdaVerificacion });
        if (estado.verificacion) {
          const enlace = document.createElement("a");
          enlace.href = estado.verificacion.replace(/\/$/, "") + "/certificados/?c=" + encodeURIComponent(insertada.codigo);
          enlace.target = "_blank";
          enlace.rel = "noreferrer";
          enlace.textContent = "Ver";
          celdaVerificacion.append(enlace);
        }
      } catch (error) {
        celdaResultado.textContent = "Error · " + error.message;
        celdaResultado.className = "mal-etiqueta";
        $("resumen-resultado").textContent = "Cortado en " + hoja.etiqueta + " fila " + fila.numero;
        $("crudo-resultado").textContent = JSON.stringify(estado.resultados, null, 2);
        return;
      }
    }
  }

  $("resumen-resultado").textContent = estado.resultados.length + (estado.resultados.length === 1 ? " fila escrita" : " filas escritas");
  $("crudo-resultado").textContent = JSON.stringify(estado.resultados, null, 2);
  await esperarQr();
}

async function esperarQr() {
  if (estado.resultados.length === 0) return;
  const tablas = [...new Set(estado.resultados.map((r) => r.tabla))];

  for (let intento = 0; intento < 15; intento++) {
    await new Promise((resolver) => setTimeout(resolver, 2000));
    for (const tabla of tablas) {
      const pendientes = estado.resultados.filter((r) => r.tabla === tabla);
      const respuesta = await fetch("/api/estado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabla, ids: pendientes.map((r) => r.id) }),
      });
      const { filas } = await respuesta.json();
      for (const actual of filas ?? []) {
        const resultado = pendientes.find((r) => r.id === actual.id);
        if (!resultado || !actual.qr_url || resultado.qr_url) continue;
        resultado.qr_url = actual.qr_url;
        const enlace = document.createElement("a");
        enlace.href = actual.qr_url;
        enlace.target = "_blank";
        enlace.rel = "noreferrer";
        const imagen = document.createElement("img");
        imagen.src = actual.qr_url;
        imagen.alt = actual.codigo;
        imagen.width = 96;
        enlace.append(imagen);
        resultado.celdaQr.replaceChildren(enlace);
      }
    }
    $("crudo-resultado").textContent = JSON.stringify(estado.resultados, null, 2);
    if (estado.resultados.every((r) => r.qr_url)) {
      $("escribir").disabled = false;
      return;
    }
  }
  $("resumen-resultado").textContent = estado.resultados.length + " filas escritas · QR sin confirmar";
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

salud();
