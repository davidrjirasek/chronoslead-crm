/** 167 — Estado de la lista de precios: cuál rige y con qué parámetros. */
import { withAuth } from "@/lib/api";
import { puerta } from "@/server/lista-precios/http";
import { estadoListaPrecios } from "@/server/lista-precios/store";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (session) => {
  const p = puerta(session);
  if (p) return p;
  return Response.json(await estadoListaPrecios(session.organizationId));
});
