/** 167 — Todas las cargas, la más nueva primero. No hay DELETE: el historial no se borra. */
import { withAuth } from "@/lib/api";
import { puerta } from "@/server/lista-precios/http";
import { historialDeCargas } from "@/server/lista-precios/store";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (session) => {
  const g = puerta(session);
  if (g) return g;
  return Response.json({ cargas: await historialDeCargas(session.organizationId) });
});
