const estado = {
  libro: null,
  incluirDuplicados: false,
  escritura: new Map(),
  erroresHoja: new Map(),
  verificacion: null,
  enCurso: false,
};

const $ = (id) => document.getElementById(id);
const nodo = (etiqueta, texto, clase) => {
  const elemento = document.createElement(etiqueta);
  if (texto !== undefined) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
};
const cuantasFilas = (cantidad) => cantidad + (cantidad === 1 ? " fila" : " filas");
const cuantasEscritas = (cantidad) => cantidad + (cantidad === 1 ? " escrita" : " escritas");
const claveDeFila = (hoja, fila) => hoja.clave + ":" + fila.numero;

function estadoDeFila(hoja, fila) {
  const guardado = estado.escritura.get(claveDeFila(hoja, fila));
  if (guardado) return guardado;
  if (fila.problemas.length > 0) return { tipo: "invalida" };
  if (fila.duplicado && !estado.incluirDuplicados) return { tipo: "duplicada", codigo: fila.duplicado.codigo };
  return { tipo: "lista" };
}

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

function celdaDeEstado(hoja, fila) {
  const celda = nodo("td");
  const actual = estadoDeFila(hoja, fila);
  if (actual.tipo === "invalida") {
    for (const problema of fila.problemas) celda.append(nodo("div", problema, "problema"));
  } else if (actual.tipo === "duplicada") {
    celda.append(nodo("span", "ya cargado · " + actual.codigo, "duplicada"));
  } else if (actual.tipo === "error") {
    celda.append(nodo("span", "error · " + actual.mensaje, "mal-etiqueta"));
  } else if (actual.tipo === "escrita") {
    celda.append(nodo("span", "Escrito · " + actual.codigo, "ok"));
  } else {
    celda.append(nodo("span", "OK", "ok"));
  }
  return celda;
}

function bloqueDeHoja(hoja) {
  const bloque = nodo("div", undefined, "hoja");
  bloque.append(nodo("h3", hoja.etiqueta + " · " + cuantasFilas(hoja.filas.length)));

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
    tr.append(celdaDeEstado(hoja, fila));
    tabla.append(tr);
  }

  bloque.append(tabla);
  return bloque;
}

// La revisión cuenta el estado vigente: una fila escrita deja de ser lista.
function pintarValidacion() {
  const libro = estado.libro;
  const contenedor = $("hojas");
  contenedor.replaceChildren();
  for (const hoja of libro.hojas) contenedor.append(bloqueDeHoja(hoja));

  const cuenta = { lista: 0, escrita: 0, duplicada: 0, error: 0, invalida: 0 };
  for (const hoja of libro.hojas) {
    for (const fila of hoja.filas) cuenta[estadoDeFila(hoja, fila).tipo] += 1;
  }

  const partes = [];
  if (cuenta.lista > 0) partes.push(cuenta.lista === 1 ? "1 fila lista" : cuenta.lista + " filas listas");
  if (cuenta.escrita > 0) partes.push(cuenta.escrita + (cuenta.escrita === 1 ? " escrita" : " escritas"));
  if (cuenta.error > 0) partes.push(cuenta.error + " con error");
  if (cuenta.duplicada > 0) partes.push(cuenta.duplicada + (cuenta.duplicada === 1 ? " ya cargada" : " ya cargadas"));
  if (cuenta.invalida > 0) partes.push(cuenta.invalida + (cuenta.invalida === 1 ? " inválida" : " inválidas"));

  $("resumen").textContent = partes.length > 0 ? partes.join(" · ") : "Sin filas";
  $("crudo").textContent = JSON.stringify(libro, null, 2);
  $("escribir").textContent = "Escribir " + cuantasFilas(cuenta.lista);
  $("escribir").disabled = estado.enCurso || cuenta.lista === 0;
  $("escribir").hidden = estado.escritura.size > 0;
  $("validacion").hidden = false;
}

async function cargarArchivo(archivo) {
  estado.libro = null;
  estado.escritura = new Map();
  estado.erroresHoja = new Map();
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
    estado.incluirDuplicados = false;
    $("incluir").checked = false;
    $("incluir").disabled = false;
    $("escribir").hidden = false;
    $("resultado").hidden = true;
    $("mensaje").hidden = true;
    pintarValidacion();
  } catch (error) {
    mostrarMensaje("Lectura: " + error.message, true);
  }
}

function filasEnEstado(hoja, tipo) {
  return hoja.filas.filter((fila) => estadoDeFila(hoja, fila).tipo === tipo);
}

function bloqueDeResultado(hoja) {
  const bloque = nodo("div", undefined, "hoja");
  const escritas = filasEnEstado(hoja, "escrita").length;
  const titulo = nodo("h3");
  titulo.textContent = hoja.etiqueta + " · " + cuantasEscritas(escritas);
  const errorHoja = estado.erroresHoja.get(hoja.clave);
  if (errorHoja) titulo.textContent += " · error: " + errorHoja;
  bloque.append(titulo);

  if (hoja.error) {
    bloque.append(nodo("p", hoja.error, "problema"));
    return bloque;
  }

  const tabla = nodo("table");
  const encabezado = nodo("tr");
  for (const tituloColumna of ["Fila", "Resultado", "QR", "Verificación"]) encabezado.append(nodo("th", tituloColumna));
  tabla.append(encabezado);

  let reintentables = 0;
  for (const fila of hoja.filas) {
    const actual = estadoDeFila(hoja, fila);
    if (actual.tipo === "error") reintentables += 1;
    const tr = nodo("tr");
    tr.append(nodo("td", String(fila.numero)));

    const celdaResultado = nodo("td");
    const celdaQr = nodo("td");
    const celdaVerificacion = nodo("td");
    if (actual.tipo === "escrita") {
      celdaResultado.append(nodo("span", "Escrito · " + actual.codigo, "ok"));
      if (actual.qr_url) {
        const enlace = document.createElement("a");
        enlace.href = actual.qr_url;
        enlace.target = "_blank";
        enlace.rel = "noreferrer";
        const imagen = document.createElement("img");
        imagen.src = actual.qr_url;
        imagen.alt = actual.codigo;
        imagen.width = 96;
        enlace.append(imagen);
        celdaQr.append(enlace);
      } else {
        celdaQr.textContent = "…";
      }
      if (estado.verificacion) {
        const enlace = document.createElement("a");
        enlace.href = estado.verificacion.replace(/\/$/, "") + "/certificados/?c=" + encodeURIComponent(actual.codigo);
        enlace.target = "_blank";
        enlace.rel = "noreferrer";
        enlace.textContent = "Ver";
        celdaVerificacion.append(enlace);
      }
    } else if (actual.tipo === "duplicada") {
      celdaResultado.append(nodo("span", "ya cargado · " + actual.codigo, "duplicada"));
    } else if (actual.tipo === "invalida") {
      for (const problema of fila.problemas) celdaResultado.append(nodo("div", problema, "problema"));
    } else if (actual.tipo === "error") {
      celdaResultado.append(nodo("span", "error · " + actual.mensaje, "mal-etiqueta"));
    } else {
      celdaResultado.textContent = "pendiente";
    }

    tr.append(celdaResultado, celdaQr, celdaVerificacion);
    tabla.append(tr);
  }

  bloque.append(tabla);

  if (reintentables > 0 && !estado.enCurso) {
    const boton = nodo("button", "Reintentar " + hoja.etiqueta + " · " + cuantasFilas(reintentables));
    boton.type = "button";
    boton.addEventListener("click", () => reintentar(hoja));
    bloque.append(boton);
  }

  return bloque;
}

function pintarResultado() {
  pintarValidacion();
  const contenedor = $("resultados-hojas");
  contenedor.replaceChildren();
  for (const hoja of estado.libro.hojas) contenedor.append(bloqueDeResultado(hoja));

  let escritas = 0;
  let conError = 0;
  for (const hoja of estado.libro.hojas) {
    escritas += filasEnEstado(hoja, "escrita").length;
    conError += filasEnEstado(hoja, "error").length;
  }
  $("resumen-resultado").textContent = cuantasEscritas(escritas) + (conError > 0 ? " · " + conError + " con error" : "");
  $("crudo-resultado").textContent = JSON.stringify(
    estado.libro.hojas.map((hoja) => ({
      hoja: hoja.etiqueta,
      filas: hoja.filas.map((fila) => ({ numero: fila.numero, ...estadoDeFila(hoja, fila) })),
    })),
    null,
    2,
  );
}

async function escribirFila(hoja, fila) {
  const respuesta = await fetch("/api/escribir", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tabla: hoja.tabla, fila: fila.datos }),
  });
  const insertada = await respuesta.json();
  if (insertada.error) throw new Error(insertada.error);
  estado.escritura.set(claveDeFila(hoja, fila), { tipo: "escrita", id: insertada.id, codigo: insertada.codigo, qr_url: insertada.qr_url ?? null });
}

function marcarEnCurso(valor) {
  estado.enCurso = valor;
  document.documentElement.dataset.enCurso = valor ? "1" : "0";
}

async function reintentar(hoja) {
  if (estado.enCurso) return;
  marcarEnCurso(true);
  pintarResultado();
  await escribirHoja(hoja, true);
  await esperarQr();
  marcarEnCurso(false);
  pintarResultado();
}

async function escribirHoja(hoja, reintento) {
  const pendientes = reintento ? filasEnEstado(hoja, "error") : filasEnEstado(hoja, "lista");
  if (pendientes.length === 0) return;
  estado.erroresHoja.delete(hoja.clave);
  pintarResultado();

  for (let i = 0; i < pendientes.length; i++) {
    try {
      await escribirFila(hoja, pendientes[i]);
      pintarResultado();
    } catch (error) {
      estado.escritura.set(claveDeFila(hoja, pendientes[i]), { tipo: "error", mensaje: error.message });
      for (const resto of pendientes.slice(i + 1)) {
        estado.escritura.set(claveDeFila(hoja, resto), { tipo: "error", mensaje: "sin escribir" });
      }
      estado.erroresHoja.set(hoja.clave, error.message);
      pintarResultado();
      return;
    }
  }
}

async function escribirTodo() {
  if (!estado.libro || estado.enCurso) return;
  marcarEnCurso(true);
  $("escribir").disabled = true;
  $("incluir").disabled = true;
  $("resultado").hidden = false;
  pintarResultado();
  for (const hoja of estado.libro.hojas) {
    if (hoja.error) continue;
    await escribirHoja(hoja, false);
  }
  await esperarQr();
  marcarEnCurso(false);
  pintarResultado();
}

async function esperarQr() {
  const pendientes = [];
  for (const hoja of estado.libro.hojas) {
    for (const fila of hoja.filas) {
      const actual = estadoDeFila(hoja, fila);
      if (actual.tipo === "escrita" && !actual.qr_url) pendientes.push({ hoja, actual });
    }
  }
  if (pendientes.length === 0) return;

  for (let intento = 0; intento < 15; intento++) {
    await new Promise((resolver) => setTimeout(resolver, 2000));
    for (const tabla of [...new Set(pendientes.map((p) => p.hoja.tabla))]) {
      const grupo = pendientes.filter((p) => p.hoja.tabla === tabla);
      const respuesta = await fetch("/api/estado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabla, ids: grupo.map((p) => p.actual.id) }),
      });
      const { filas } = await respuesta.json();
      for (const encontrada of filas ?? []) {
        const objetivo = grupo.find((p) => p.actual.id === encontrada.id);
        if (objetivo && encontrada.qr_url) objetivo.actual.qr_url = encontrada.qr_url;
      }
      pintarResultado();
    }
    if (pendientes.every((p) => p.actual.qr_url)) return;
  }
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
$("incluir").addEventListener("change", (evento) => {
  estado.incluirDuplicados = evento.target.checked;
  pintarValidacion();
});
$("escribir").addEventListener("click", escribirTodo);

salud();
