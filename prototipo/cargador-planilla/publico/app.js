const estado = {
  libro: null,
  faltantes: [],
  incluirDuplicados: false,
  escritura: new Map(),
  erroresHoja: new Map(),
  verificacion: null,
  enCurso: false,
  fase: "vacio",
  progreso: { hechas: 0, total: 0 },
  qrVencidos: new Set(),
};

document.documentElement.dataset.enCurso = "0";

const $ = (id) => document.getElementById(id);
const nodo = (etiqueta, texto, clase) => {
  const elemento = document.createElement(etiqueta);
  if (texto !== undefined) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
};
const cuantosCertificados = (cantidad) => cantidad + (cantidad === 1 ? " certificado" : " certificados");
const cuantasHojas = (cantidad) => cantidad + (cantidad === 1 ? " hoja" : " hojas");
const claveDeFila = (hoja, fila) => hoja.clave + ":" + fila.numero;

const fechaCorta = new Intl.DateTimeFormat("es-BO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

function estadoDeFila(hoja, fila) {
  const guardado = estado.escritura.get(claveDeFila(hoja, fila));
  if (guardado) return guardado;
  if (fila.problemas.length > 0) return { tipo: "invalida" };
  if (fila.duplicado) {
    return estado.incluirDuplicados
      ? { tipo: "duplicada-incluida", codigo: fila.duplicado.codigo }
      : { tipo: "duplicada", codigo: fila.duplicado.codigo };
  }
  return { tipo: "lista" };
}

function filasEnEstado(hoja, tipo) {
  return hoja.filas.filter((fila) => estadoDeFila(hoja, fila).tipo === tipo);
}

function filasPorEmitir(hoja) {
  return hoja.filas.filter((fila) => {
    const tipo = estadoDeFila(hoja, fila).tipo;
    return tipo === "lista" || tipo === "duplicada-incluida";
  });
}

function textoDeValor(campo, valor) {
  if (valor === undefined || valor === null || valor === "") return "";
  if (campo.tipo === "fecha") {
    const fecha = new Date(valor + "T00:00:00Z");
    if (!Number.isNaN(fecha.getTime())) return fechaCorta.format(fecha);
  }
  return String(valor);
}

function chip(texto, variante) {
  const elemento = nodo("span", undefined, "chip chip-" + variante);
  elemento.append(nodo("span", undefined, "chip-punto"));
  elemento.append(document.createTextNode(texto));
  elemento.querySelector(".chip-punto").setAttribute("aria-hidden", "true");
  return elemento;
}

function alerta(texto, opciones = {}) {
  const caja = nodo("div", undefined, "alerta");
  caja.setAttribute("role", "alert");
  const icono = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icono.setAttribute("class", "icono");
  icono.setAttribute("viewBox", "0 0 24 24");
  icono.setAttribute("aria-hidden", "true");
  const circulo = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circulo.setAttribute("cx", "12");
  circulo.setAttribute("cy", "12");
  circulo.setAttribute("r", "9");
  const linea = document.createElementNS("http://www.w3.org/2000/svg", "path");
  linea.setAttribute("d", "M12 8v5");
  const punto = document.createElementNS("http://www.w3.org/2000/svg", "path");
  punto.setAttribute("d", "M12 16h.01");
  icono.append(circulo, linea, punto);

  const cuerpo = nodo("div", undefined, "alerta-cuerpo");
  if (opciones.titulo) cuerpo.append(nodo("p", opciones.titulo, "alerta-titulo"));
  cuerpo.append(nodo("p", texto, "alerta-texto"));
  if (opciones.detalle) {
    const detalles = nodo("details", undefined, "alerta-detalle");
    detalles.append(nodo("summary", "Detalle técnico"));
    detalles.append(nodo("code", opciones.detalle, "alerta-codigo"));
    cuerpo.append(detalles);
  }
  caja.append(icono, cuerpo);
  return caja;
}

function celdaDato(campo, fila) {
  const valor = textoDeValor(campo, fila.datos[campo.nombre]);
  const celda = nodo("td", valor === "" ? "—" : valor, "celda-dato" + (campo.tipo === "fecha" ? " celda-fecha" : "") + (valor === "" ? " dato-vacio" : ""));
  celda.dataset.etiqueta = campo.etiqueta;
  if (valor.length > 32) celda.title = valor;
  return celda;
}

function mensajeCorto(mensaje) {
  return mensaje.startsWith("HTTP ") ? mensaje.split(" · ")[0] : mensaje;
}

function celdaEstado(hoja, fila, clase, opciones = {}) {
  const celda = nodo("td", undefined, clase);
  celda.dataset.etiqueta = clase === "celda-resultado" ? "Resultado" : "Estado";
  const cuerpo = nodo("div", undefined, "celda-cuerpo");
  const actual = estadoDeFila(hoja, fila);
  if (actual.tipo === "invalida") {
    cuerpo.append(chip("Con problemas", "error"));
    cuerpo.append(nodo("p", "Corregir en el archivo", "accion-estado"));
    const lista = nodo("ul", undefined, "problemas");
    for (const problema of fila.problemas) lista.append(nodo("li", problema));
    cuerpo.append(lista);
  } else if (actual.tipo === "duplicada" || actual.tipo === "duplicada-incluida") {
    cuerpo.append(chip("Ya cargada", "duplicada"));
    if (actual.tipo === "duplicada-incluida") cuerpo.append(nodo("span", "se incluirá", "chip-nota"));
    cuerpo.append(nodo("code", actual.codigo, "codigo"));
  } else if (actual.tipo === "error") {
    cuerpo.append(chip("No se pudo escribir", "error"));
    cuerpo.append(nodo("p", "Reintentar", "accion-estado"));
    const detalle = nodo("span", mensajeCorto(actual.mensaje), "detalle-error");
    detalle.title = actual.mensaje;
    cuerpo.append(detalle);
  } else if (actual.tipo === "escrita") {
    cuerpo.append(chip("Emitido", "emitido"));
    if (!opciones.codigoAparte) cuerpo.append(nodo("code", actual.codigo, "codigo"));
  } else if (actual.tipo === "escribiendo") {
    cuerpo.append(chip("Emitiendo…", "leyendo"));
  } else {
    cuerpo.append(chip("Lista", "lista"));
  }
  celda.append(cuerpo);
  return celda;
}

function numeroDeFila(fila) {
  const celda = nodo("td", String(fila.numero), "celda-numero");
  celda.dataset.etiqueta = "Fila";
  return celda;
}

function tablaDeRevision(hoja) {
  const tabla = nodo("table", undefined, "tabla tabla-revision");
  const encabezado = nodo("tr");
  encabezado.append(nodo("th", "Fila"));
  for (const campo of hoja.columnas) encabezado.append(nodo("th", campo.etiqueta));
  encabezado.append(nodo("th", "Estado"));
  const thead = nodo("thead");
  thead.append(encabezado);
  tabla.append(thead);

  const tbody = nodo("tbody");
  for (const fila of hoja.filas) {
    const tr = nodo("tr");
    tr.append(numeroDeFila(fila));
    for (const campo of hoja.columnas) tr.append(celdaDato(campo, fila));
    tr.append(celdaEstado(hoja, fila, "celda-estado"));
    tbody.append(tr);
  }
  tabla.append(tbody);
  const marco = nodo("div", undefined, "tabla-marco");
  marco.append(tabla);
  return marco;
}

function celdaQr(hoja, fila, actual) {
  const celda = nodo("td", undefined, "celda-qr");
  celda.dataset.etiqueta = "QR";
  if (actual.tipo !== "escrita") return celda;
  const cuerpo = nodo("div", undefined, "celda-cuerpo");
  celda.append(cuerpo);

  const marco = nodo("span", undefined, "qr-marco");
  const espera = nodo("span", "Generando…", "qr-espera");
  marco.append(espera);

  if (actual.qr_url) {
    const enlace = document.createElement("a");
    enlace.href = actual.qr_url;
    enlace.target = "_blank";
    enlace.rel = "noreferrer";
    enlace.setAttribute("aria-label", "Abrir el QR de " + actual.codigo);
    const imagen = document.createElement("img");
    imagen.src = actual.qr_url;
    imagen.alt = "";
    imagen.width = 120;
    imagen.height = 120;
    imagen.addEventListener("load", () => espera.remove(), { once: true });
    if (imagen.complete && imagen.naturalWidth > 0) espera.remove();
    enlace.append(imagen);
    marco.append(enlace);
    cuerpo.append(marco);
    cuerpo.append(nodo("code", actual.codigo, "codigo qr-codigo"));
    return celda;
  }

  const vencido = estado.qrVencidos.has(claveDeFila(hoja, fila));
  marco.classList.toggle("qr-vencido", vencido);
  if (vencido) espera.textContent = "QR no generado";
  cuerpo.append(marco);
  if (vencido) {
    const boton = nodo("button", "Reintentar", "qr-reintento");
    boton.type = "button";
    boton.setAttribute("aria-label", "Reintentar el QR de " + actual.codigo);
    boton.addEventListener("click", reintentarQr);
    cuerpo.append(boton);
    cuerpo.append(nodo("code", actual.codigo, "codigo qr-codigo"));
  }
  return celda;
}

function celdaVerificacion(actual) {
  const celda = nodo("td", undefined, "celda-verificacion");
  celda.dataset.etiqueta = "Verificación";
  if (actual.tipo !== "escrita" || !estado.verificacion) return celda;
  const enlace = document.createElement("a");
  enlace.href = estado.verificacion.replace(/\/$/, "") + "/certificados/?c=" + encodeURIComponent(actual.codigo);
  enlace.target = "_blank";
  enlace.rel = "noreferrer";
  enlace.textContent = "Verificar";
  enlace.setAttribute("aria-label", "Verificar " + actual.codigo + " en el sitio público");
  celda.append(enlace);
  return celda;
}

function tablaDeResultado(hoja) {
  const tabla = nodo("table", undefined, "tabla tabla-resultado");
  const encabezado = nodo("tr");
  encabezado.append(nodo("th", "Fila"));
  for (const campo of hoja.columnas) encabezado.append(nodo("th", campo.etiqueta));
  encabezado.append(nodo("th", "Resultado"), nodo("th", "QR"), nodo("th", "Verificación"));
  const thead = nodo("thead");
  thead.append(encabezado);
  tabla.append(thead);

  const tbody = nodo("tbody");
  for (const fila of hoja.filas) {
    const actual = estadoDeFila(hoja, fila);
    const tr = nodo("tr");
    tr.append(numeroDeFila(fila));
    for (const campo of hoja.columnas) tr.append(celdaDato(campo, fila));
    tr.append(celdaEstado(hoja, fila, "celda-resultado", { codigoAparte: true }), celdaQr(hoja, fila, actual), celdaVerificacion(actual));
    tbody.append(tr);
  }
  tabla.append(tbody);
  const marco = nodo("div", undefined, "tabla-marco");
  marco.append(tabla);
  return marco;
}

function bloqueDeHoja(hoja) {
  const bloque = nodo("div", undefined, "hoja");
  const cabecera = nodo("div", undefined, "hoja-cabecera");
  const titulo = nodo("h3");
  titulo.append(document.createTextNode(hoja.etiqueta + " · "), nodo("span", cuantosCertificados(hoja.filas.length), "conteo"));
  cabecera.append(titulo);
  bloque.append(cabecera);

  if (hoja.error) {
    bloque.append(alerta(hoja.error));
    return bloque;
  }
  for (const aviso of hoja.avisos) bloque.append(nodo("p", aviso, "aviso"));
  if (hoja.filas.length === 0) {
    bloque.append(nodo("p", "Hoja sin filas", "vacio-hoja"));
    return bloque;
  }
  bloque.append(tablaDeRevision(hoja));
  return bloque;
}

// La revisión cuenta el estado vigente: una fila emitida deja de estar pendiente.
function pintarValidacion() {
  const libro = estado.libro;
  const contenedor = $("hojas");
  contenedor.replaceChildren();
  for (const hoja of libro.hojas) contenedor.append(bloqueDeHoja(hoja));

  const cuenta = { lista: 0, incluida: 0, escrita: 0, duplicada: 0, error: 0, invalida: 0 };
  for (const hoja of libro.hojas) {
    for (const fila of hoja.filas) {
      const tipo = estadoDeFila(hoja, fila).tipo;
      if (tipo === "duplicada-incluida") cuenta.incluida += 1;
      else cuenta[tipo] += 1;
    }
  }
  const porEmitir = cuenta.lista + cuenta.incluida;
  const yaCargadas = cuenta.duplicada + cuenta.incluida;

  const partes = [];
  if (porEmitir > 0) partes.push(porEmitir + " por emitir");
  if (yaCargadas > 0) partes.push(yaCargadas + (yaCargadas === 1 ? " ya cargada" : " ya cargadas"));
  if (cuenta.invalida > 0) partes.push(cuenta.invalida + " con problemas");
  if (cuenta.escrita > 0) partes.push(cuenta.escrita + (cuenta.escrita === 1 ? " emitido" : " emitidos"));
  if (cuenta.error > 0) partes.push(cuenta.error + (cuenta.error === 1 ? " con error" : " con errores"));

  $("resumen").textContent = partes.length > 0 ? partes.join(" · ") : "Sin filas";
  $("barra-resumen").textContent = porEmitir > 0 ? porEmitir + " por emitir" : "Nada por emitir";
  $("crudo").textContent = JSON.stringify(libro, null, 2);

  const faltan = estado.faltantes.length > 0;
  $("faltante").hidden = !faltan;
  if (faltan) {
    const nombres = estado.faltantes.map((falta) => falta.etiqueta).join(" y ");
    $("faltante-texto").textContent = "Falta la hoja " + nombres + ".";
    $("faltante-detalle").textContent = "El archivo trae " + libro.hojas.map((hoja) => hoja.etiqueta).join(" y ") + ". La emisión cubre solo lo que trae.";
  }

  $("incluir-texto").textContent = yaCargadas > 0 ? "Incluir " + (yaCargadas === 1 ? "1 ya cargada" : yaCargadas + " ya cargadas") : "Incluir ya cargadas";
  $("escribir").textContent = "Emitir " + cuantosCertificados(porEmitir);
  $("escribir").disabled = estado.enCurso || porEmitir === 0;
  $("validacion").hidden = estado.fase !== "revision";
}

function bloqueDeResultado(hoja) {
  const bloque = nodo("div", undefined, "hoja");
  const emitidas = filasEnEstado(hoja, "escrita").length;
  const reintentables = filasEnEstado(hoja, "error").length;
  const errorHoja = estado.erroresHoja.get(hoja.clave);

  const cabecera = nodo("div", undefined, "hoja-cabecera");
  const titulo = nodo("h3");
  titulo.append(document.createTextNode(hoja.etiqueta + " · "), nodo("span", emitidas + (emitidas === 1 ? " emitido" : " emitidos"), "conteo"));
  cabecera.append(titulo);
  if (reintentables > 0 && !estado.enCurso) {
    const boton = nodo("button", "Reintentar " + hoja.etiqueta + " · " + cuantosCertificados(reintentables), "boton boton-secundario");
    boton.type = "button";
    boton.addEventListener("click", () => reintentar(hoja));
    cabecera.append(boton);
  }
  bloque.append(cabecera);

  if (hoja.error) {
    bloque.append(alerta(hoja.error));
    return bloque;
  }
  if (errorHoja) {
    bloque.append(alerta("No se escribió " + hoja.etiqueta + ". Reintenta; si sigue, avisa a sistemas.", { detalle: errorHoja }));
  }
  if (hoja.filas.length > 0) bloque.append(tablaDeResultado(hoja));
  return bloque;
}

function pintarResultado() {
  pintarValidacion();
  const contenedor = $("resultados-hojas");
  contenedor.replaceChildren();
  for (const hoja of estado.libro.hojas) contenedor.append(bloqueDeResultado(hoja));

  const cuenta = { escrita: 0, error: 0, invalida: 0, duplicada: 0 };
  for (const hoja of estado.libro.hojas) {
    for (const fila of hoja.filas) {
      const tipo = estadoDeFila(hoja, fila).tipo;
      if (tipo === "duplicada" || tipo === "duplicada-incluida") cuenta.duplicada += 1;
      else if (cuenta[tipo] !== undefined) cuenta[tipo] += 1;
    }
  }
  const partes = [];
  if (cuenta.escrita > 0) partes.push(cuenta.escrita + (cuenta.escrita === 1 ? " emitido" : " emitidos"));
  if (cuenta.error > 0) partes.push(cuenta.error + (cuenta.error === 1 ? " con error" : " con errores"));
  if (cuenta.invalida > 0) partes.push(cuenta.invalida + " con problemas");
  if (cuenta.duplicada > 0) partes.push(cuenta.duplicada + (cuenta.duplicada === 1 ? " ya cargada" : " ya cargadas"));
  $("resumen-resultado").textContent = partes.length > 0 ? partes.join(" · ") : "Sin filas";

  $("crudo-resultado").textContent = JSON.stringify(
    estado.libro.hojas.map((hoja) => ({
      hoja: hoja.etiqueta,
      filas: hoja.filas.map((fila) => ({ numero: fila.numero, ...estadoDeFila(hoja, fila) })),
    })),
    null,
    2,
  );

  const enMarcha = estado.enCurso && estado.progreso.hechas < estado.progreso.total;
  $("progreso").hidden = !enMarcha;
  if (enMarcha) {
    const { hechas, total } = estado.progreso;
    $("progreso-texto").textContent = "Emitiendo " + hechas + " de " + total + "…";
    $("progreso-valor").style.width = Math.round((hechas / total) * 100) + "%";
  }
}

async function salud() {
  const linea = $("salud");
  try {
    const datos = await (await fetch("/api/salud")).json();
    estado.verificacion = datos.verificacion;
    linea.classList.add(datos.supabase ? "conectada" : "sin-conexion");
    $("salud-texto").textContent = datos.supabase ? "Base conectada" : "Base sin conexión";
  } catch {
    linea.classList.add("sin-conexion");
    $("salud-texto").textContent = "Servidor local sin respuesta";
  }
}

function mostrarMensaje(texto, conPlantilla) {
  $("mensaje-texto").textContent = texto;
  $("mensaje-accion").hidden = !conPlantilla;
  $("mensaje").hidden = false;
}

function ocultarMensaje() {
  $("mensaje").hidden = true;
  $("mensaje-texto").textContent = "";
  $("mensaje-accion").hidden = true;
}

function esPlanilla(archivo) {
  return /\.(xlsx|xls)$/i.test(archivo.name);
}

function zonaLeyendo(archivo) {
  $("zona").classList.add("leyendo");
  $("zona").setAttribute("aria-busy", "true");
  $("zona-titulo").textContent = "Leyendo planilla…";
  $("zona-ayuda").textContent = archivo.name;
}

function zonaLista() {
  $("zona").classList.remove("leyendo");
  $("zona").removeAttribute("aria-busy");
  $("zona-titulo").textContent = "Arrastra la planilla .xlsx o haz clic";
  $("zona-ayuda").textContent = "Máximo 20 MB";
}

function mostrarPlanilla() {
  $("preparacion").hidden = false;
  $("archivo-cargado").hidden = true;
}

function preguntar(opciones, alAceptar) {
  const dialogo = $("dialogo");
  $("dialogo-titulo").textContent = opciones.titulo;
  $("dialogo-texto").textContent = opciones.texto;
  $("dialogo-detalle").textContent = opciones.detalle ?? "";
  $("dialogo-detalle").hidden = !opciones.detalle;
  $("dialogo-aceptar").textContent = opciones.aceptar;
  dialogo.returnValue = "";
  const alCerrar = () => {
    dialogo.removeEventListener("close", alCerrar);
    if (dialogo.returnValue === "si") alAceptar();
  };
  dialogo.addEventListener("close", alCerrar);
  dialogo.showModal();
}

async function cargarArchivo(archivo) {
  if (estado.enCurso) return;
  if (!esPlanilla(archivo)) {
    mostrarMensaje(archivo.name + " no es un Excel válido.", true);
    mostrarPlanilla();
    return;
  }
  estado.libro = null;
  estado.faltantes = [];
  estado.escritura = new Map();
  estado.erroresHoja = new Map();
  estado.qrVencidos = new Set();
  estado.fase = "vacio";
  estado.progreso = { hechas: 0, total: 0 };
  ocultarMensaje();
  $("validacion").hidden = true;
  $("resultado").hidden = true;
  zonaLeyendo(archivo);
  try {
    const respuesta = await fetch("/api/planilla", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: archivo,
    });
    const libro = await respuesta.json();
    if (libro.error) {
      mostrarMensaje(libro.error, true);
      zonaLista();
      mostrarPlanilla();
      return;
    }
    const filas = libro.hojas.reduce((total, hoja) => total + hoja.filas.length, 0);
    estado.libro = libro;
    estado.faltantes = libro.faltantes ?? [];
    estado.incluirDuplicados = false;
    $("incluir").checked = false;
    $("incluir").disabled = false;
    $("archivo-nombre").textContent = archivo.name;
    $("archivo-nombre").title = archivo.name;
    $("archivo-meta").textContent = cuantasHojas(libro.hojas.length) + " · " + cuantosCertificados(filas);
    $("preparacion").hidden = true;
    $("archivo-cargado").hidden = false;
    estado.fase = "revision";
    pintarValidacion();
    $("t-revision").focus();
  } catch {
    mostrarMensaje("No se pudo leer la planilla.", true);
    zonaLista();
    mostrarPlanilla();
  }
}

async function escribirFila(hoja, fila) {
  estado.escritura.set(claveDeFila(hoja, fila), { tipo: "escribiendo" });
  pintarResultado();
  const respuesta = await fetch("/api/escribir", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hoja: hoja.clave, fila: fila.datos }),
  });
  const insertada = await respuesta.json();
  if (insertada.error) throw new Error(insertada.error);
  estado.escritura.set(claveDeFila(hoja, fila), { tipo: "escrita", id: insertada.id, codigo: insertada.codigo, qr_url: insertada.qr_url ?? null });
}

function marcarEnCurso(valor) {
  estado.enCurso = valor;
  document.documentElement.dataset.enCurso = valor ? "1" : "0";
  $("cambiar").disabled = valor;
  $("incluir").disabled = valor;
}

async function escribirHoja(hoja, reintento) {
  const pendientes = reintento ? filasEnEstado(hoja, "error") : filasPorEmitir(hoja);
  if (pendientes.length === 0) return;
  estado.erroresHoja.delete(hoja.clave);
  pintarResultado();

  for (let i = 0; i < pendientes.length; i++) {
    try {
      await escribirFila(hoja, pendientes[i]);
      estado.progreso.hechas += 1;
      pintarResultado();
    } catch (error) {
      estado.escritura.set(claveDeFila(hoja, pendientes[i]), { tipo: "error", mensaje: error.message });
      for (const resto of pendientes.slice(i + 1)) {
        estado.escritura.set(claveDeFila(hoja, resto), { tipo: "error", mensaje: "Sin escribir" });
      }
      estado.erroresHoja.set(hoja.clave, error.message);
      estado.progreso.hechas = estado.progreso.total;
      pintarResultado();
      return;
    }
  }
}

async function escribirTodo() {
  if (!estado.libro || estado.enCurso) return;
  const total = estado.libro.hojas.reduce((suma, hoja) => suma + filasPorEmitir(hoja).length, 0);
  if (total === 0) return;
  marcarEnCurso(true);
  estado.fase = "resultado";
  estado.progreso = { hechas: 0, total };
  $("resultado").hidden = false;
  pintarResultado();
  $("t-resultado").focus();
  for (const hoja of estado.libro.hojas) {
    if (hoja.error) continue;
    await escribirHoja(hoja, false);
  }
  await esperarQr();
  marcarEnCurso(false);
  pintarResultado();
  $("resumen-resultado").focus();
}

async function reintentar(hoja) {
  if (estado.enCurso) return;
  marcarEnCurso(true);
  estado.progreso = { hechas: 0, total: filasEnEstado(hoja, "error").length };
  pintarResultado();
  await escribirHoja(hoja, true);
  await esperarQr();
  marcarEnCurso(false);
  pintarResultado();
  $("resumen-resultado").focus();
}

async function reintentarQr() {
  if (estado.enCurso) return;
  marcarEnCurso(true);
  await esperarQr();
  marcarEnCurso(false);
  pintarResultado();
}

async function esperarQr() {
  const pendientes = [];
  for (const hoja of estado.libro.hojas) {
    for (const fila of hoja.filas) {
      const actual = estadoDeFila(hoja, fila);
      if (actual.tipo === "escrita" && !actual.qr_url) pendientes.push({ hoja, fila, actual });
    }
  }
  if (pendientes.length === 0) return;
  for (const pendiente of pendientes) estado.qrVencidos.delete(claveDeFila(pendiente.hoja, pendiente.fila));
  pintarResultado();

  for (let intento = 0; intento < 15; intento++) {
    await new Promise((resolver) => setTimeout(resolver, 2000));
    let cambio = false;
    for (const clave of [...new Set(pendientes.map((p) => p.hoja.clave))]) {
      const grupo = pendientes.filter((p) => p.hoja.clave === clave);
      const respuesta = await fetch("/api/estado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hoja: clave, ids: grupo.map((p) => p.actual.id) }),
      });
      const { filas } = await respuesta.json();
      for (const encontrada of filas ?? []) {
        const objetivo = grupo.find((p) => p.actual.id === encontrada.id);
        if (objetivo && encontrada.qr_url && !objetivo.actual.qr_url) {
          objetivo.actual.qr_url = encontrada.qr_url;
          cambio = true;
        }
      }
    }
    if (cambio) pintarResultado();
    if (pendientes.every((p) => p.actual.qr_url)) return;
  }

  for (const pendiente of pendientes) {
    if (!pendiente.actual.qr_url) estado.qrVencidos.add(claveDeFila(pendiente.hoja, pendiente.fila));
  }
}

// La barra fija de móvil reserva su alto al final del documento: el contenido no queda debajo.
const barraAcciones = $("barra-acciones");
const medirBarra = () => {
  const alto = barraAcciones.getClientRects().length > 0 ? Math.ceil(barraAcciones.getBoundingClientRect().height) : 0;
  document.documentElement.style.setProperty("--alto-barra", alto + "px");
};
new ResizeObserver(medirBarra).observe(barraAcciones);
medirBarra();

const panelPlanilla = $("panel-planilla");
let arrastres = 0;

$("archivo").addEventListener("change", (evento) => {
  const archivo = evento.target.files?.[0];
  evento.target.value = "";
  if (archivo) cargarArchivo(archivo);
});
$("zona").addEventListener("click", () => $("archivo").click());
$("cambiar").addEventListener("click", () => {
  if (estado.fase === "resultado") {
    preguntar(
      { titulo: "Cambiar de archivo", texto: "Se pierden los códigos y QR de esta carga.", aceptar: "Cambiar" },
      () => $("archivo").click(),
    );
    return;
  }
  $("archivo").click();
});
$("dialogo-cancelar").addEventListener("click", () => $("dialogo").close("no"));
$("dialogo-aceptar").addEventListener("click", () => $("dialogo").close("si"));

panelPlanilla.addEventListener("dragenter", (evento) => {
  evento.preventDefault();
  arrastres += 1;
  panelPlanilla.classList.add("arrastrando");
});
panelPlanilla.addEventListener("dragover", (evento) => evento.preventDefault());
panelPlanilla.addEventListener("dragleave", () => {
  arrastres = Math.max(0, arrastres - 1);
  if (arrastres === 0) panelPlanilla.classList.remove("arrastrando");
});
panelPlanilla.addEventListener("drop", (evento) => {
  evento.preventDefault();
  arrastres = 0;
  panelPlanilla.classList.remove("arrastrando");
  const archivo = evento.dataTransfer?.files?.[0];
  if (archivo) cargarArchivo(archivo);
});
$("incluir").addEventListener("change", (evento) => {
  estado.incluirDuplicados = evento.target.checked;
  pintarValidacion();
});
$("escribir").addEventListener("click", () => {
  if (estado.enCurso || !estado.libro) return;
  const total = estado.libro.hojas.reduce((suma, hoja) => suma + filasPorEmitir(hoja).length, 0);
  if (total === 0) return;
  const faltan = estado.faltantes.map((falta) => falta.etiqueta).join(" y ");
  preguntar(
    {
      titulo: "Emitir en producción",
      texto: "Vas a emitir " + cuantosCertificados(total) + " en producción.",
      detalle: faltan
        ? "Falta la hoja " + faltan + ". Se emite solo lo que trae el archivo."
        : "La escritura va a cbhe.org.bo y los QR quedan públicos.",
      aceptar: "Emitir " + cuantosCertificados(total),
    },
    escribirTodo,
  );
});

salud();
