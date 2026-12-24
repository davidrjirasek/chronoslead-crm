import { z } from "zod";
import { apiError, parseBody, withAuth } from "@/lib/api";
import { getBranding } from "@/server/branding";
import {
  agregarInversion,
  borrarInversion,
  fijarResponsable,
  listarInversion,
  miembrosParaElegir,
  responsableDeInversion,
} from "@/server/ads/inversion";

export const dynamic = "force-dynamic";

/** Día del negocio, y que exista de verdad: nada de 2026-02-31. */
const DIA = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const t = Date.parse(`${d}T12:00:00Z`);
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
  }, "Esa fecha no existe");

/**
 * 174 — La inversión en pauta de este negocio y quién tiene que cargarla.
 *
 * El responsable va acá y no en la fila: «quién cargó» sale de la sesión y es
 * histórico; «quién debe cargar» se elige una vez, y es lo único que permite
 * recordarle a alguien que NO cargó.
 */
export const GET = withAuth(async (session) => {
  const [filas, responsable, miembros, branding] = await Promise.all([
    listarInversion(session.organizationId),
    responsableDeInversion(session.organizationId),
    miembrosParaElegir(session.organizationId),
    getBranding(session.organizationId),
  ]);
  return Response.json({
    filas,
    responsable,
    miembros,
    moneda: branding.currency,
  });
});

const altaSchema = z.object({
  startDay: DIA,
  endDay: DIA.nullable().optional(),
  amountCents: z.number().int().min(1).max(1_000_000_000_00),
  note: z.string().trim().max(120).nullable().optional(),
});

export const POST = withAuth(async (session, req: Request) => {
  const body = await parseBody(req, altaSchema);
  if (!body.ok) return body.response;
  const { startDay, endDay = null, amountCents, note = null } = body.data;
  if (endDay && endDay < startDay) {
    return apiError(422, "rango_invalido", "El fin no puede ser antes del comienzo");
  }
  const branding = await getBranding(session.organizationId);
  const { id } = await agregarInversion({
    organizationId: session.organizationId,
    startDay,
    endDay,
    amountCents,
    currency: branding.currency,
    note,
    loadedByUserId: session.userId,
  });
  return Response.json({ id });
});

const responsableSchema = z.object({
  userId: z.string().min(1).nullable(),
  /** Con código de país. Vacío = no se le avisa por WhatsApp. */
  phone: z.string().trim().max(30).nullable().optional(),
});

export const PUT = withAuth(async (session, req: Request) => {
  const body = await parseBody(req, responsableSchema);
  if (!body.ok) return body.response;
  // Solo alguien del negocio: designar a un ajeno dejaría el recordatorio
  // saliendo hacia afuera de la organización.
  if (body.data.userId) {
    const miembros = await miembrosParaElegir(session.organizationId);
    if (!miembros.some((m) => m.id === body.data.userId)) {
      return apiError(422, "no_es_miembro", "Esa persona no es de este equipo");
    }
  }
  await fijarResponsable(
    session.organizationId,
    body.data.userId,
    body.data.phone ?? null
  );
  return Response.json({ ok: true });
});

const bajaSchema = z.object({ id: z.string().min(1) });

export const DELETE = withAuth(async (session, req: Request) => {
  const body = await parseBody(req, bajaSchema);
  if (!body.ok) return body.response;
  const ok = await borrarInversion(session.organizationId, body.data.id);
  if (!ok) return apiError(404, "not_found", "Esa carga no existe");
  return Response.json({ ok: true });
});
