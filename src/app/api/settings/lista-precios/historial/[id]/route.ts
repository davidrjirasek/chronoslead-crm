/** 167 — Una carga con el texto exacto que leyó el agente desde entonces. */
import { apiError, withAuth } from "@/lib/api";
import { puerta } from "@/server/lista-precios/http";
import { detalleDeCarga } from "@/server/lista-precios/store";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (session, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const g = puerta(session);
  if (g) return g;
  const { id } = await ctx.params;
  const carga = await detalleDeCarga(session.organizationId, id);
  if (!carga) return apiError(404, "not_found", "Esa carga no existe");
  return Response.json({ carga });
});
