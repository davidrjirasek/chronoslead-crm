/**
 * 170 — Lo que la familia elige en la landing, puesto en orden.
 *
 * La pantalla pública muestra días y, dentro de cada día, horarios. El motor
 * devuelve una lista plana de instantes. Agrupar y rotular vive acá —y no en
 * la página— porque es lo único de esta función que se puede probar sin
 * navegador, y porque equivocarse de zona horaria no se ve: produce una
 * pantalla que ofrece las 09:20 y agenda a las 06:20.
 */

export type HuecoPublico = { startUtc: string };

export type DiaConHorarios = {
  /** `YYYY-MM-DD` en la zona del negocio. */
  dia: string;
  /** Para el encabezado: «martes 22 de diciembre». */
  etiqueta: string;
  horarios: { startUtc: string; hora: string }[];
};

/** `2026-12-22T12:20:00.000Z` → `{ dia: "2026-12-22", hora: "09:20" }` en tz. */
export function enZona(
  startUtc: string,
  timezone: string
): { dia: string; hora: string } | null {
  const d = new Date(startUtc);
  if (Number.isNaN(d.getTime())) return null;
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  const dia = `${v("year")}-${v("month")}-${v("day")}`;
  // En-CA da «24» para la medianoche; el resto del sistema usa «00».
  const hh = v("hour") === "24" ? "00" : v("hour");
  return { dia, hora: `${hh}:${v("minute")}` };
}

/** «martes 22 de diciembre», como lo lee una madre, sin el año ni el huso. */
export function etiquetaDeDia(dia: string, timezone: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dia;
  const texto = new Intl.DateTimeFormat("es-PY", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Agrupa por día, conservando el orden y **sin recortar**: si un día tiene diez
 * turnos, se muestran los diez. Recortar «para que entre» esconde justo el
 * horario que a esa familia le servía.
 */
export function porDia(
  huecos: readonly HuecoPublico[],
  timezone: string
): DiaConHorarios[] {
  const mapa = new Map<string, DiaConHorarios>();
  for (const h of huecos) {
    const z = enZona(h.startUtc, timezone);
    if (!z) continue;
    let dia = mapa.get(z.dia);
    if (!dia) {
      dia = { dia: z.dia, etiqueta: etiquetaDeDia(z.dia, timezone), horarios: [] };
      mapa.set(z.dia, dia);
    }
    dia.horarios.push({ startUtc: h.startUtc, hora: z.hora });
  }
  return [...mapa.values()];
}

export type DatosDeAgendamiento = {
  nombre: string;
  apellido: string;
  telefono: string;
  alumno: string;
  grado: string;
  plan: string;
  startUtc: string;
  /** La casilla de presencia del alumno, tal como llegó del formulario. */
  confirmaPresencia: boolean;
};

export type Validacion =
  | { ok: true; datos: DatosDeAgendamiento & { nombreCompleto: string; telefono: string } }
  | { ok: false; motivo: string };

/** Mínimo de dígitos de un teléfono CON código de país. */
const MIN_DIGITOS = 11;

/**
 * Valida lo que llega del formulario público.
 *
 * **La casilla se comprueba acá además de en la pantalla.** Lo que decide el
 * navegador no decide nada: se habilita un botón deshabilitado en diez
 * segundos. Y el costo de que entre una cita sin esa confirmación no es un
 * dato mal cargado, es una entrevista perdida —dos personas esperando y el
 * alumno que no vino—.
 */
export function validarAgendamiento(bruto: {
  nombre?: unknown;
  apellido?: unknown;
  telefono?: unknown;
  alumno?: unknown;
  grado?: unknown;
  plan?: unknown;
  startUtc?: unknown;
  confirmaPresencia?: unknown;
}): Validacion {
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const nombre = texto(bruto.nombre);
  const apellido = texto(bruto.apellido);
  const alumno = texto(bruto.alumno);
  const grado = texto(bruto.grado);
  const plan = texto(bruto.plan);
  const startUtc = texto(bruto.startUtc);
  const telefono = texto(bruto.telefono).replace(/\D/g, "");
  const confirmaPresencia = bruto.confirmaPresencia === true;

  if (!confirmaPresencia) {
    return {
      ok: false,
      motivo: "Falta confirmar que el alumno postulante va a estar presente.",
    };
  }
  if (!nombre || !apellido) return { ok: false, motivo: "Escribí tu nombre y tu apellido." };
  if (telefono.length < MIN_DIGITOS) {
    return {
      ok: false,
      motivo: "El teléfono tiene que llevar el código del país (595 en Paraguay).",
    };
  }
  if (!alumno) return { ok: false, motivo: "Escribí el nombre del alumno postulante." };
  if (!grado) return { ok: false, motivo: "Elegí el grado o curso al que ingresaría." };
  if (!plan) return { ok: false, motivo: "Elegí el plan que te interesa." };
  if (!startUtc || Number.isNaN(Date.parse(startUtc))) {
    return { ok: false, motivo: "Elegí un día y un horario." };
  }

  return {
    ok: true,
    datos: {
      nombre,
      apellido,
      telefono,
      alumno,
      grado,
      plan,
      startUtc,
      confirmaPresencia,
      nombreCompleto: `${nombre} ${apellido}`.replace(/\s+/g, " ").trim(),
    },
  };
}

/**
 * 170 — El calendario de mes, como el que usan Calendly y Go High Level.
 *
 * La tira de días que tuvo la primera versión funcionaba con pocos días y
 * fallaba justo en el caso real: Cerritos abre tres días por semana durante
 * seis semanas, o sea veinticuatro. Arrastrando no se ve la forma del mes, y
 * la pregunta que la familia tiene en la cabeza no es «¿qué horarios hay?»
 * sino «¿cuándo puedo ir?».
 */

/** `2026-12` — el mes al que pertenece un día. */
export function mesDe(dia: string): string {
  return dia.slice(0, 7);
}

/** Los meses que tienen al menos un turno, en orden. */
export function mesesConTurnos(dias: readonly { dia: string }[]): string[] {
  const vistos: string[] = [];
  for (const d of dias) {
    const m = mesDe(d.dia);
    if (!vistos.includes(m)) vistos.push(m);
  }
  return vistos;
}

/** «Diciembre de 2026», para el encabezado del calendario. */
export function etiquetaDeMes(mes: string): string {
  const d = new Date(`${mes}-01T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return mes;
  const texto = new Intl.DateTimeFormat("es-PY", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(d);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * La grilla del mes: seis filas de siete, de lunes a domingo, con los días de
 * los meses vecinos en `null` para que no se puedan tocar.
 *
 * Se arma acá y no con `monthWeeks` del calendario del operador porque aquella
 * devuelve el rango visible de UNA vista con su propia semana; esta necesita
 * exactamente el mes pedido y nada más.
 */
export function grillaDelMes(mes: string): (string | null)[][] {
  const [anio, m] = mes.split("-").map(Number);
  if (!anio || !m) return [];
  const primero = new Date(Date.UTC(anio, m - 1, 1));
  const diasDelMes = new Date(Date.UTC(anio, m, 0)).getUTCDate();
  // getUTCDay: 0 es domingo. La semana se muestra de lunes a domingo.
  const desplazamiento = (primero.getUTCDay() + 6) % 7;

  const celdas: (string | null)[] = Array(desplazamiento).fill(null);
  for (let d = 1; d <= diasDelMes; d++) {
    celdas.push(`${mes}-${String(d).padStart(2, "0")}`);
  }
  while (celdas.length % 7 !== 0) celdas.push(null);

  const filas: (string | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) filas.push(celdas.slice(i, i + 7));
  return filas;
}
