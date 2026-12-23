import { z } from "zod";
import { apiError, parseBody, withAuth } from "@/lib/api";
import { parseRangeQuery } from "@/lib/time/calendar";
import { agendaDisabledResponse, agendaEnabled } from "@/server/agenda/flag";
import {
  listBookings,
  listBookingsInRange,
  listPendingOutcome,
} from "@/server/agenda/queries";
import { getSettings } from "@/server/agenda/settings";
import { etapaGanadaDe } from "@/server/leads/etapa-ganada";
import { getBranding } from "@/server/branding";
import { createBlock, createSessionBooking } from "@/server/agenda/service";
import { bookingErrorResponse, bookingPayload } from "@/server/agenda/http";
import { recursosActivos } from "@/server/agenda/recursos";

export const dynamic = "force-dynamic";

/**
 * 215 — Con `?from=AAAA-MM-DD&to=AAAA-MM-DD` (días del negocio, inclusivos,
 * máximo 92), TODAS las citas de ese rango para el calendario, en orden, más
 * lo que la pantalla necesita para pintarlas: `timezone`, `weeklyHours`,
 * `range` y `truncated` (tope de seguridad de 3 000).
 *
 * Sin parámetros responde EXACTAMENTE lo de siempre (`{ bookings }`, las
 * últimas 200): es lo que leen los guiones E2E de 015. Un rango que no cuadra
 * (uno solo de los dos, fecha inexistente, al revés o demasiado largo) es 422
 * `invalid_range`.
 */
export const GET = withAuth(async (session, req: Request) => {
  if (!agendaEnabled()) return agendaDisabledResponse();
  const url = new URL(req.url);

  /**
   * 174 — `?pendientes=1`: las entrevistas que ya pasaron y nadie cerró.
   *
   * Va aparte del rango a propósito. Lo que hay que cerrar no vive en el mes
   * que el operador está mirando: son las de atrás, y justamente por eso se
   * le pierden de vista.
   */
  if (url.searchParams.get("pendientes") === "1") {
    const settings = await getSettings(session.organizationId);
    const [bookings, ganada, branding] = await Promise.all([
      listPendingOutcome(session.organizationId, settings),
      etapaGanadaDe(session.organizationId),
      getBranding(session.organizationId),
    ]);
    // 174 — La etapa ganada viaja con su NOMBRE: el botón dice «Cliente» o
    // «Matriculado» según cómo la haya llamado cada negocio en su Pipeline, y
    // así la pregunta tiene sentido en cada casa sin configurar nada aparte.
    return Response.json({
      bookings,
      timezone: settings.timezone,
      etapaGanada: ganada,
      moneda: branding.currency,
    });
  }

  const query = parseRangeQuery(url.searchParams.get("from"), url.searchParams.get("to"));
  if (!query.ok) return apiError(422, "invalid_range", query.message);
  if (!query.range) {
    const bookings = await listBookings(session.organizationId);
    return Response.json({ bookings });
  }

  const settings = await getSettings(session.organizationId);
  const { bookings, truncated } = await listBookingsInRange(
    session.organizationId,
    query.range,
    settings
  );
  return Response.json({
    bookings,
    timezone: settings.timezone,
    weeklyHours: settings.weeklyHours,
    range: query.range,
    truncated,
    // 146 — Quién atiende, para pintar cada cita de su color y poder filtrar.
    // Lista vacía en las organizaciones que no usan recursos, y entonces la
    // pantalla es exactamente la de antes.
    recursos: (await recursosActivos(session.organizationId)).map((r) => ({
      id: r.id,
      name: r.name,
      color: r.color,
    })),
  });
});

const postSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("session"),
    contactId: z.string().min(1),
    conversationId: z.string().min(1).nullish(),
    startUtc: z.string().min(1),
    notes: z.string().nullish(),
    /**
     * 146 — En qué agenda va. El operador SÍ lo elige: no viene de una oferta
     * previa, viene de la pantalla, donde está mirando la agenda de alguien.
     * Nulo o ausente = la agenda única de siempre.
     */
    resourceId: z.string().min(1).nullish(),
    /**
     * 171 — Los datos de ESTA entrevista —alumno, curso, plan—, los mismos
     * que pide el formulario público. Se guardan en la cita, no en el
     * contacto: un encargado con dos hijos son dos entrevistas.
     */
    datos: z.record(z.string().min(1).max(40), z.string().max(200)).optional(),
  }),
  z.object({
    kind: z.literal("block"),
    startUtc: z.string().min(1),
    durationMinutes: z.number().int().min(5).max(600),
    notes: z.string().nullish(),
  }),
]);

/**
 * 015 — El operador agenda o bloquea.
 *
 * Responde **201**, igual que la superficie del bot: el código de creación es
 * contrato, no un detalle.
 *
 * A diferencia del agente, el operador NO pasa por `offered_slot`: elige de la
 * disponibilidad que está viendo en pantalla. La re-validación y el candado
 * anti doble-booking sí aplican igual.
 */
export const POST = withAuth(async (session, req: Request) => {
  if (!agendaEnabled()) return agendaDisabledResponse();
  const body = await parseBody(req, postSchema);
  if (!body.ok) return body.response;

  try {
    if (body.data.kind === "block") {
      const block = await createBlock({
        organizationId: session.organizationId,
        startUtc: body.data.startUtc,
        durationMinutes: body.data.durationMinutes,
        notes: body.data.notes ?? null,
      });
      return Response.json({ booking: { id: block.id } }, { status: 201 });
    }

    const result = await createSessionBooking({
      organizationId: session.organizationId,
      contactId: body.data.contactId,
      conversationId: body.data.conversationId ?? null,
      startUtc: body.data.startUtc,
      notes: body.data.notes ?? null,
      source: "manual",
      requireOffer: false,
      resourceId: body.data.resourceId ?? null,
      datos: body.data.datos ?? null,
    });
    return Response.json(
      { booking: { id: result.booking.id }, ...bookingPayload(result) },
      { status: 201 }
    );
  } catch (err) {
    return bookingErrorResponse(err);
  }
});
