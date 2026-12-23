import {
  addDaysISO,
  dayLabelOfDateInTz,
  todayInTz,
} from "@/lib/time/slots";
import {
  buildCandidateSlots,
  computeAvailability,
} from "@/server/agenda/availability";
import { getSettings } from "@/server/agenda/settings";
import {
  aLoLargoDelDia,
  armarHuecos,
  daysWithAgenda,
  menuDeHuecos,
} from "@/server/agenda/spread";
import { replaceOffers } from "@/server/agenda/offers";
import {
  BookingError,
  cancelForConversation,
  createSessionBooking,
  proximaCitaDeLaConversacion,
  rescheduleForConversation,
} from "@/server/agenda/service";
import {
  recursosActivos,
  resolverRecurso,
  type Recurso,
} from "@/server/agenda/recursos";

/**
 * 015 — Lo que el agente incluido puede hacer con la agenda.
 *
 * Vive aquí y no en el pipeline para que el pipeline no aprenda de agendas: el
 * turno pide "ofrece" o "reserva" y recibe el texto que hay que mandar.
 *
 * Regla que atraviesa las dos operaciones: el modelo NO redacta horarios. Pide
 * ofrecer, y el motor pega las etiquetas reales. Si el modelo inventa un
 * instante al reservar, el motor lo rechaza y se re-ofrece — nunca se agenda
 * algo que el cliente no eligió.
 */

/** Cuántos huecos se le enseñan al cliente en un mensaje. */
const SHOWN = 3;
/** Cuántos se guardan como reservables: el catálogo es más ancho que el menú. */
const OFFERED = 12;
/** Cuántas horas por día entran en el catálogo. */
const POR_DIA = 3;

export type AgendaTurn = {
  /** Lo que hay que enviarle al cliente. */
  text: string;
  /** false ⇒ el motor no pudo; el turno sigue, sin agendar. */
  ok: boolean;
};

/** YYYY-MM-DD de verdad; lo que escriba el modelo no se cree sin mirar. */
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = (v: string | undefined): string | null =>
  v && FECHA.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) ? v : null;

/**
 * El día como sujeto de una frase. «hoy» y «mañana» ya son el sujeto y no
 * llevan artículo: «El mañana jueves ya está completo» fue justo lo que salió
 * en la prueba del 23-dic.
 */
function comoSujeto(dateIso: string, tz: string, now: Date): string {
  const etiqueta = dayLabelOfDateInTz(dateIso, tz, now);
  const propio = /^(hoy|mañana|ayer)\b/i.test(etiqueta);
  const frase = propio ? etiqueta : `el ${etiqueta}`;
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

export async function offerSlots(input: {
  organizationId: string;
  conversationId: string;
  intro?: string;
  /** 146 — El nombre que escribió el modelo; se resuelve contra los reales. */
  resource?: string;
  /**
   * 172 — Un día concreto: «¿tienen el miércoles?». El motor responde ese día
   * con la verdad —cerrado, lleno, pasado, fuera de horizonte— en vez de
   * repetir la misma lista de siempre.
   */
  date?: string;
  /** 172 — Correr la ventana hacia adelante: «la próxima semana». */
  desde?: string;
}): Promise<AgendaTurn> {
  const settings = await getSettings(input.organizationId);
  const now = new Date();
  const tz = settings.timezone;
  const hoy = todayInTz(now, tz);
  const horizonte = addDaysISO(hoy, settings.maxDaysAhead);

  // 146 — Lista vacía si la organización no usa recursos, y entonces todo lo
  // de abajo se comporta exactamente como antes de esa spec.
  const recursos = await recursosActivos(input.organizationId);
  let recurso: Recurso | null = null;
  if (recursos.length > 0) {
    recurso = resolverRecurso(input.resource, recursos);
    if (!recurso) {
      // No se adivina. Preguntar cuesta un mensaje; acertar mal cuesta la cita
      // y la confianza de quien esperaba a la otra persona.
      return {
        ok: false,
        text: `Para darte los horarios correctos necesito saber con quién sería: ${recursos
          .map((r) => r.name)
          .join(" o ")}.`,
      };
    }
  }

  const date = fechaValida(input.date);
  const desde = fechaValida(input.desde);

  /** El reparto normal, desde `arranca` en adelante. Es también el plan B. */
  const repartoDesde = async (arranca: string) => {
    const todos = await computeAvailability(input.organizationId, {
      settings,
      now,
      recurso,
      ...(arranca > hoy ? { fromISO: arranca } : {}),
    });
    return armarHuecos({
      todos,
      timezone: tz,
      now,
      maxDaysAhead: settings.maxDaysAhead,
      limit: OFFERED,
      perDay: POR_DIA,
      });
  };

  // ---- Un día concreto -----------------------------------------------------
  if (date) {
    const dentro = date >= hoy && date <= horizonte;
    const todos = dentro
      ? await computeAvailability(input.organizationId, {
          settings,
          now,
          recurso,
          fromISO: date,
          toISO: date,
        })
      : [];
    const { slots, query } = armarHuecos({
      todos,
      timezone: tz,
      now,
      maxDaysAhead: settings.maxDaysAhead,
      limit: OFFERED,
      perDay: POR_DIA,
      date,
      candidatosDelDia: dentro
        ? buildCandidateSlots(settings, date, date).length
        : 0,
    });

    if (query.status === "available") {
      // De un día concreto se enseñan horas repartidas a lo largo del día, no
      // las tres primeras: cortar por el principio deja todo en la mañana.
      const shown = aLoLargoDelDia(slots, SHOWN);
      await registrarOferta(input, slots, recurso);
      const intro =
        input.intro?.trim() ||
        `Para ${comoSujeto(date, tz, now).toLowerCase()} tengo:`;
      const cola =
        slots.length > shown.length
          ? "\nEse día tengo más horarios; si preferís otra hora, decime cuál y la busco."
          : "";
      return { ok: true, text: `${intro}\n${lista(shown)}${cola}` };
    }

    // Ese día no se puede. Se dice POR QUÉ y se ofrece lo que sí hay: repetir
    // la lista de siempre sin explicar es justamente lo que se vino a arreglar.
    const motivo =
      query.status === "closed"
        ? `${comoSujeto(date, tz, now)} no tenemos atención.`
        : query.status === "full"
          ? `${comoSujeto(date, tz, now)} ya está completo.`
          : query.status === "past"
            ? "Esa fecha ya pasó."
            : `Todavía no abrimos la agenda hasta esa fecha; llego hasta el ${dayLabelOfDateInTz(horizonte, tz, now)}.`;

    // Para «ya pasó» o «muy lejos» se busca desde hoy; para un día cerrado o
    // lleno, desde ese mismo día en adelante, que es lo que la familia quería.
    const alternativas = await repartoDesde(
      query.status === "closed" || query.status === "full" ? date : hoy
    );
    const shown = menuDeHuecos(alternativas.slots, SHOWN);
    if (shown.length === 0) return { ok: false, text: motivo };

    await registrarOferta(input, alternativas.slots, recurso);
    return { ok: true, text: `${motivo} Lo que sí tengo:\n${lista(shown)}` };
  }

  // ---- El reparto de siempre ----------------------------------------------
  const { slots } = await repartoDesde(desde ?? hoy);

  if (slots.length === 0) {
    // Agenda llena no es un error: es una respuesta que el cliente entiende.
    return {
      ok: false,
      text:
        input.intro?.trim() ||
        "Por ahora no me quedan horarios libres. Déjame confirmarlo con el equipo y te aviso.",
    };
  }

  await registrarOferta(input, slots, recurso);

  const shown = menuDeHuecos(slots, SHOWN);
  const intro = input.intro?.trim() || "Tengo estos horarios disponibles:";
  // 172 — Si quedan días que no entraron en el menú, se dice. El motor puede
  // afirmarlo porque mira la agenda; el modelo, no.
  const cola =
    daysWithAgenda(slots).length > new Set(shown.map((s) => s.dayIso)).size
      ? "\nSi ninguno te sirve, decime qué día te queda mejor y lo busco."
      : "";
  return { ok: true, text: `${intro}\n${lista(shown)}${cola}` };
}

const lista = (shown: { dayLabel: string; time: string }[]) =>
  shown.map((s) => `• ${s.dayLabel} a las ${s.time}`).join("\n");

/**
 * Se REGISTRA todo el catálogo, no solo lo que se enseña: si el cliente pide
 * otro día, el agente tiene alternativas legítimas que aceptar.
 */
async function registrarOferta(
  input: { organizationId: string; conversationId: string },
  slots: { startUtc: string; label: string }[],
  recurso: Recurso | null
): Promise<void> {
  await replaceOffers(
    input.organizationId,
    input.conversationId,
    slots.map((s) => ({
      startUtc: s.startUtc,
      label: s.label,
      // 146 — El recurso viaja con la oferta: al reservar, el instante ya
      // sabe de quién era.
      resourceId: recurso?.id ?? null,
    }))
  );
}

export async function bookSlot(input: {
  organizationId: string;
  conversationId: string;
  startUtc: string;
  confirmation?: string;
  /** El cliente confirmó que quiere una cita ADEMÁS de la que ya tiene. */
  allowSecond?: boolean;
}): Promise<AgendaTurn & {
  label?: string;
  enlace?: string | null;
  /** 146 — De quién quedó la cita: el aviso lo necesita para saber a quién avisar. */
  resourceId?: string | null;
}> {
  // 142 — Antes de crear, mirar si esta persona ya tiene una cita abierta.
  //
  // El 10-nov-2026 una clienta con turno para el jueves pidió agendar otra
  // vez; el agente le creó uno para el miércoles sin enterarse del primero, y
  // el equipo quedó con dos citas de la misma persona. «Quiero agendar» de
  // alguien que ya tiene cita casi siempre significa «quiero moverla», y
  // preguntarlo es lo que haría una persona.
  if (!input.allowSecond) {
    const yaTiene = await proximaCitaDeLaConversacion(
      input.organizationId,
      input.conversationId
    );
    if (yaTiene) {
      return {
        ok: false,
        text: `Antes de agendarte, ojo: ya tenés una cita con nosotros el ${yaTiene}. ¿Querés que te la mueva a este horario nuevo, o preferís dejar las dos?`,
      };
    }
  }

  try {
    const result = await createSessionBooking({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      startUtc: input.startUtc,
      source: "ai",
      requireOffer: true,
    });

    const base =
      input.confirmation?.trim() || `¡Listo! Te agendé para ${result.label}.`;
    // 142: la etiqueta sube con el turno porque el aviso al equipo la
    // necesita, y recalcularla después sería leer dos veces lo mismo.
    if (result.meetingLink) {
      return {
        ok: true,
        label: result.label,
        resourceId: result.booking.resourceId,
        // 145: el enlace sube con el turno porque el aviso al equipo lo
        // necesita. Quien atiende tiene que poder entrar a la misma reunión.
        enlace: result.meetingLink,
        text: `${base}\nEnlace: ${result.meetingLink}`,
      };
    }
    if (result.linkPending) {
      // La cita existe; el enlace no. No se promete lo que no se tiene.
      return {
        ok: true,
        label: result.label,
        resourceId: result.booking.resourceId,
        text: `${base}\nEn un momento te comparto el enlace por aquí.`,
      };
    }
    return {
      ok: true,
      label: result.label,
      resourceId: result.booking.resourceId,
      text: base,
    };
  } catch (err) {
    if (!(err instanceof BookingError)) throw err;

    // Se ocupó o el modelo inventó la hora: en ambos casos se re-ofrece con
    // datos reales en vez de discutir con el cliente.
    if (err.slots.length > 0) {
      const lista = err.slots
        .slice(0, SHOWN)
        .map((s) => `• ${s.label}`)
        .join("\n");
      const disculpa =
        err.code === "slot_taken"
          ? "Se me acaba de ocupar ese horario, ¡perdón!"
          : "Déjame confirmarte los horarios que tengo:";
      return { ok: false, text: `${disculpa}\n${lista}` };
    }
    return {
      ok: false,
      text: "No pude agendarlo en este momento. Lo reviso con el equipo y te confirmo.",
    };
  }
}

/**
 * 142 — Mover la cita de esta conversación.
 *
 * Mismas reglas que reservar: el instante tiene que estar entre los ofrecidos.
 * Si el cliente dice «el jueves» a secas, el modelo tiene que pedir `offer_slots`
 * primero — el jueves puede tener dos horarios y elegir por él es inventar.
 */
export async function rescheduleSlot(input: {
  organizationId: string;
  conversationId: string;
  startUtc: string;
  confirmation?: string;
}): Promise<AgendaTurn & {
  label?: string;
  anterior?: string;
  resourceId?: string | null;
}> {
  try {
    const result = await rescheduleForConversation({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      startUtc: input.startUtc,
    });
    const base =
      input.confirmation?.trim() || `¡Listo! La moví para ${result.label}.`;
    if (result.meetingLink) {
      return {
        ok: true,
        label: result.label,
        resourceId: result.booking.resourceId,
        text: `${base}\nEnlace: ${result.meetingLink}`,
      };
    }
    return {
      ok: true,
      label: result.label,
      resourceId: result.booking.resourceId,
      text: base,
    };
  } catch (err) {
    if (!(err instanceof BookingError)) throw err;

    if (err.code === "not_found") {
      // No hay cita que mover: lo honesto es decirlo y ofrecer agendar.
      return {
        ok: false,
        text: "No encuentro una cita activa tuya para mover. ¿Querés que te agende una?",
      };
    }
    if (err.slots.length > 0) {
      const lista = err.slots
        .slice(0, SHOWN)
        .map((s) => `• ${s.label}`)
        .join("\n");
      const disculpa =
        err.code === "slot_taken"
          ? "Se me acaba de ocupar ese horario, ¡perdón!"
          : "Déjame confirmarte los horarios que tengo:";
      return { ok: false, text: `${disculpa}\n${lista}` };
    }
    return {
      ok: false,
      text: "No pude moverla en este momento. Lo reviso con el equipo y te confirmo.",
    };
  }
}

/**
 * 142 — Cancelar la cita de esta conversación.
 *
 * Hasta la 142 esto no existía a propósito: la nota de `api/bot/bookings`
 * decía que cancelar era decisión del dueño y que el camino era el handoff.
 * El dueño pidió lo contrario el 10-nov-2026, con un motivo fuerte: escalar
 * dejaba la cita en pie y la promesa sin cumplir.
 *
 * Lo que se conserva de aquella intención está en el prompt, no acá: antes de
 * cancelar, el agente ofrece mover. Cancelar es la última opción, no la
 * primera.
 */
export async function cancelSlot(input: {
  organizationId: string;
  conversationId: string;
  confirmation?: string;
}): Promise<AgendaTurn & { label?: string; resourceId?: string | null }> {
  try {
    const result = await cancelForConversation({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
    });
    const base =
      input.confirmation?.trim() ||
      `Listo, cancelé tu cita de ${result.label}. Cuando quieras retomarla, avisame y la agendamos.`;
    return {
      ok: true,
      label: result.label,
      resourceId: result.booking.resourceId,
      text: base,
    };
  } catch (err) {
    if (!(err instanceof BookingError)) throw err;
    if (err.code === "not_found") {
      return {
        ok: false,
        text: "No encuentro una cita activa tuya para cancelar. ¿Querés que revise algo más?",
      };
    }
    return {
      ok: false,
      text: "No pude cancelarla en este momento. Lo reviso con el equipo y te confirmo.",
    };
  }
}
