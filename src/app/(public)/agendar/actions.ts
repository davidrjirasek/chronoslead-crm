"use server";

import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeMx } from "@/lib/meta/client";
import { getOrCreateContactByIdentity } from "@/server/inbox/identity";
import { createLeadForContact } from "@/server/inbox/lead-activity";
import { upsertFicha } from "@/server/bot/ficha";
import { createSessionBooking, BookingError } from "@/server/agenda/service";
import { computeAvailability } from "@/server/agenda/availability";
import { getSettings } from "@/server/agenda/settings";
import { recursosActivos } from "@/server/agenda/recursos";
import { currentTenantOrg } from "@/server/tenant/current";
import { agendaEnabled } from "@/server/agenda/flag";
import {
  porDia,
  validarAgendamiento,
  type DiaConHorarios,
} from "@/lib/bookings/agendar-publico";

/**
 * 170 — La familia agenda su entrevista desde la landing, sin login.
 *
 * Entra al CRM por la MISMA puerta que un mensaje de WhatsApp —contacto, lead
 * y ficha— y reserva con el MISMO motor que usa el agente. Esa es la razón de
 * que no haga falta sincronizar nada: no hay dos agendas que puedan venderse
 * el mismo horario, hay una.
 */

export type EstadoDeAgenda =
  | { paso: "formulario"; error: string | null; dias?: DiaConHorarios[] }
  | { paso: "listo"; cuando: string };

/**
 * Es una superficie pública y lo que reparte son turnos de un colegio: treinta
 * por semana. Sin tope, una tarde de aburrimiento los agota.
 */
const LIMITE_POR_TELEFONO = { windowMs: 24 * 60 * 60_000, max: 3 };
const LIMITE_GENERAL = { windowMs: 10 * 60_000, max: 20 };

const ERROR_GENERICO =
  "No pudimos agendar en este momento. Escribinos por WhatsApp y lo vemos enseguida.";

export async function agendarAction(
  _prev: EstadoDeAgenda,
  formData: FormData
): Promise<EstadoDeAgenda> {
  const org = await currentTenantOrg();
  // Suspendida no agenda: se retira el servicio, no los datos. «Gracia» sí,
  // que es vencida pero dentro del plazo y el cliente sigue atendiendo.
  if (!org || !agendaEnabled() || org.estado.estado === "suspendida") {
    return { paso: "formulario", error: ERROR_GENERICO };
  }

  const v = validarAgendamiento({
    nombre: formData.get("nombre"),
    apellido: formData.get("apellido"),
    telefono: formData.get("telefono"),
    alumno: formData.get("alumno"),
    grado: formData.get("grado"),
    plan: formData.get("plan"),
    startUtc: formData.get("startUtc"),
    // La casilla llega como "on" o no llega. Se convierte a booleano ACÁ: el
    // validador exige `true` de verdad, no cualquier cosa que parezca sí.
    confirmaPresencia: formData.get("confirmaPresencia") === "on",
  });
  if (!v.ok) return { paso: "formulario", error: v.motivo };

  const telefono = normalizeMx(v.datos.telefono);

  if (!checkRateLimit(`agendar-publico:${org.id}`, LIMITE_GENERAL).allowed) {
    return { paso: "formulario", error: ERROR_GENERICO };
  }
  if (!checkRateLimit(`agendar-publico:${org.id}:${telefono}`, LIMITE_POR_TELEFONO).allowed) {
    return {
      paso: "formulario",
      error:
        "Ya tenés entrevistas agendadas con ese teléfono. Si necesitás otra, escribinos por WhatsApp.",
    };
  }

  try {
    const { contact } = await getOrCreateContactByIdentity(org.id, {
      identity: telefono,
      channel: "whatsapp",
      phone: telefono,
      waUserId: null,
      profileName: v.datos.nombreCompleto,
    });
    await createLeadForContact({
      organizationId: org.id,
      contactId: contact.id,
      source: "sistema",
    });
    await upsertFicha({
      organizationId: org.id,
      contactId: contact.id,
      // Lo que el colegio necesita saber antes de la entrevista, en la ficha
      // y no en una nota suelta: así se ve en Contactos y en el Pipeline, y
      // cada negocio decide qué campos usa.
      ficha: {
        alumno: v.datos.alumno,
        grado: v.datos.grado,
        plan: v.datos.plan,
        origen: "landing de admisiones",
      },
    });

    // 146 — Con agenda por persona, la cita va a la única que haya; con varias,
    // a ninguna en particular (el colegio reparte internamente).
    const rec = await recursosActivos(org.id);
    const resourceId = rec.length === 1 ? rec[0]!.id : null;

    const cita = await createSessionBooking({
      organizationId: org.id,
      startUtc: v.datos.startUtc,
      source: "landing",
      contactId: contact.id,
      resourceId,
      // El horario lo eligió de la disponibilidad que le mostramos, no de una
      // oferta hecha en una conversación.
      requireOffer: false,
      // 171 — Los mismos campos que pide el formulario manual y que guarda el
      // agente. Van en la cita: son de ESTA entrevista.
      datos: { alumno: v.datos.alumno, grado: v.datos.grado, plan: v.datos.plan },
      notes: `Agendado por la familia desde la landing. Alumno: ${v.datos.alumno} · ${v.datos.grado} · ${v.datos.plan}`,
    });

    return { paso: "listo", cuando: cita.label };
  } catch (err) {
    if (err instanceof BookingError) {
      // El hueco se ocupó entre que lo mostramos y lo confirmó: se le devuelve
      // el motivo Y la lista nueva, para que elija sin volver a empezar.
      return {
        paso: "formulario",
        error: "Ese horario acaba de ocuparse. Elegí otro, por favor.",
        dias: await huecosDe(org.id),
      };
    }
    console.error("[agendar-publico] no se pudo agendar:", err);
    return { paso: "formulario", error: ERROR_GENERICO };
  }
}

/** Los huecos libres, agrupados por día, listos para la pantalla. */
export async function huecosDe(organizationId: string): Promise<DiaConHorarios[]> {
  const settings = await getSettings(organizationId);
  const rec = await recursosActivos(organizationId);
  const libres = await computeAvailability(organizationId, {
    settings,
    recurso: rec.length === 1 ? rec[0]! : null,
  });
  return porDia(libres, settings.timezone);
}
