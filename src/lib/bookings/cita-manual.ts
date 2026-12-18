import { blockStartUtc } from "@/lib/time/calendar";

/**
 * 169 — Armar una cita cargada a mano.
 *
 * La pantalla junta cuatro datos sueltos —a quién, qué día, a qué hora y en
 * qué agenda— y de ahí sale el cuerpo que entiende `POST /api/bookings`. Esa
 * traducción vive acá y no en el diálogo por una razón práctica: es lo único
 * de esta función que se puede probar sin un navegador, y es justo donde están
 * los errores que no se ven (una hora que no existe, un contacto vacío).
 *
 * **El día y la hora son los del NEGOCIO.** Es el mismo cuidado que ya tiene
 * el bloqueo: quien carga la cita puede estar en otra zona horaria —o con el
 * reloj del navegador mal— y la cita tiene que caer donde el negocio atiende,
 * no donde está la persona que la escribe.
 */

export type BorradorDeCita = {
  contactId: string;
  /** `YYYY-MM-DD` en la zona del negocio. */
  day: string;
  /** `HH:MM` en la zona del negocio. */
  time: string;
  timezone: string;
  /** 146 — Null cuando la organización tiene una sola agenda. */
  resourceId?: string | null;
  notes?: string | null;
};

export type CuerpoDeCita = {
  kind: "session";
  contactId: string;
  startUtc: string;
  resourceId: string | null;
  notes: string | null;
};

export type ResultadoDeCita =
  | { ok: true; cuerpo: CuerpoDeCita }
  | { ok: false; motivo: string };

/**
 * Valida y traduce. Devuelve el motivo en castellano porque va directo a la
 * pantalla: quien carga una cita no tiene por qué leer un código.
 */
export function cuerpoDeCita(borrador: BorradorDeCita): ResultadoDeCita {
  const contactId = borrador.contactId.trim();
  if (!contactId) return { ok: false, motivo: "Elegí a quién le agendás la cita" };

  const startUtc = blockStartUtc(borrador.day, borrador.time, borrador.timezone);
  // Pasa con un día mal escrito y con las horas que no existen el día que
  // cambia el huso: zonedWallClockToUtc devuelve null y acá se corta.
  if (!startUtc) return { ok: false, motivo: "Esa fecha y hora no existen en la zona del negocio" };

  const notes = borrador.notes?.trim();
  return {
    ok: true,
    cuerpo: {
      kind: "session",
      contactId,
      startUtc,
      resourceId: borrador.resourceId?.trim() || null,
      notes: notes || null,
    },
  };
}

/**
 * ¿Hay que preguntar en qué agenda va?
 *
 * Con una sola agenda la pregunta sobra y encima confunde: el operador elegiría
 * entre una opción. Con varias, no preguntarlo mandaría el aviso incompleto,
 * porque los destinatarios cuelgan del recurso.
 */
export function hayQueElegirAgenda(recursos: readonly unknown[]): boolean {
  return recursos.length > 1;
}

/**
 * El recurso que se propone cuando no hace falta preguntar.
 *
 * Con un solo recurso la cita va ahí: dejarla sin recurso la volvería «de la
 * agenda única» y el aviso no llegaría a quien atiende.
 */
export function agendaPorDefecto<T extends { id: string }>(
  recursos: readonly T[],
  filtroActivo: string | null
): string | null {
  if (filtroActivo) return filtroActivo;
  if (recursos.length === 1) return recursos[0]!.id;
  return null;
}

/**
 * El teléfono como lo exige el alta de contactos: solo dígitos.
 *
 * La gente escribe «+595 981 123456» y el `+` hacía fallar el alta con un
 * mensaje técnico del validador. Se limpia acá en vez de pedirle a quien carga
 * una cita que adivine el formato: el código de país lo sigue exigiendo el
 * servidor, que es donde corresponde.
 */
export function telefonoEnDigitos(bruto: string): string {
  return bruto.replace(/\D/g, "");
}
