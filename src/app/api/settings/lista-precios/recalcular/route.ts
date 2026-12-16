/** 167 — Cambiar cotización o gastos sin Excel nuevo. */
import { z } from "zod";
import { parseBody, withAuth } from "@/lib/api";
import { puerta, respuestaDeError } from "@/server/lista-precios/http";
import { etiquetaDeUsuario, recalcular } from "@/server/lista-precios/store";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  cotizacion: z.number().int().min(1000).max(100000),
  gastosUsd: z.number().int().min(0).max(10000),
  vigenteDesde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const POST = withAuth(async (session, req: Request) => {
  const g = puerta(session);
  if (g) return g;
  const body = await parseBody(req, bodySchema);
  if (!body.ok) return body.response;
  try {
    const actor = { userId: session.userId, etiqueta: await etiquetaDeUsuario(session.userId) };
    const carga = await recalcular(session.organizationId, actor, body.data);
    return Response.json({ carga }, { status: 201 });
  } catch (e) {
    return respuestaDeError(e);
  }
});
