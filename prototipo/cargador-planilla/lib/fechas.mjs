const MS_DIA = 24 * 60 * 60 * 1000;

// Excel guarda las fechas como días desde una época: 1899-12-30 para el sistema 1900 y 1904-01-01 para el sistema 1904. La aritmética es de calendario y local a propósito: sumar milisegundos a medianoche UTC corre el día en zonas al oeste de Greenwich.
export function fechaDesdeSerial(serial, usa1904) {
  const base = usa1904 ? new Date(1904, 0, 1) : new Date(1899, 11, 30);
  const dias = Math.floor(serial);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias);
}

export function serialDesdeFecha(fecha, usa1904 = false) {
  const base = usa1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const objetivo = Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  return Math.round((objetivo - base) / MS_DIA);
}

function armar(anio, mes, dia) {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const fecha = new Date(anio, mes - 1, dia);
  if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null;
  return fecha;
}

export function fechaDesdeTexto(texto) {
  const limpio = String(texto).trim();
  const iso = limpio.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return armar(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = limpio.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (local) return armar(Number(local[3]), Number(local[2]), Number(local[1]));
  return null;
}

export function aYMD(fecha) {
  const dos = (n) => String(n).padStart(2, "0");
  return fecha.getFullYear() + "-" + dos(fecha.getMonth() + 1) + "-" + dos(fecha.getDate());
}

export function aDDMMYYYY(fecha) {
  const dos = (n) => String(n).padStart(2, "0");
  return dos(fecha.getDate()) + "/" + dos(fecha.getMonth() + 1) + "/" + fecha.getFullYear();
}

// Devuelve { ok: true, valor, fecha } o { ok: false, motivo }. Acepta número serial de Excel, Date, y texto en ISO o dd/mm/aaaa.
export function convertirFecha(valor, usa1904) {
  if (valor === null || valor === undefined) return { ok: false, motivo: "vacía" };
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return { ok: false, motivo: "fecha inválida" };
    return { ok: true, valor: aYMD(valor), fecha: valor };
  }
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return { ok: false, motivo: "número inválido" };
    const fecha = fechaDesdeSerial(valor, usa1904);
    const anio = fecha.getFullYear();
    if (anio < 1900 || anio > 2100) return { ok: false, motivo: "número " + valor + " fuera del rango de fechas (¿es una fecha?)" };
    return { ok: true, valor: aYMD(fecha), fecha };
  }
  const texto = String(valor).trim();
  if (texto === "") return { ok: false, motivo: "vacía" };
  const fecha = fechaDesdeTexto(texto);
  if (!fecha && /^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}$/.test(texto)) return { ok: false, motivo: '"' + texto + '" no es una fecha real' };
  if (!fecha) return { ok: false, motivo: 'no se entiende "' + texto + '" (usá dd/mm/aaaa o aaaa-mm-dd)' };
  return { ok: true, valor: aYMD(fecha), fecha };
}
