/** 167 — Qué cambiaría con este Excel. No guarda nada. */
import { withAuth } from "@/lib/api";
import { leerFormulario, puerta, respuestaDeError } from "@/server/lista-precios/http";
import { previsualizarExcel } from "@/server/lista-precios/store";

export const dynamic = "force-dynamic";

export const POST = withAuth(async (session, req: Request) => {
  const g = puerta(session);
  if (g) return g;
  const f = await leerFormulario(req);
  if (f instanceof Response) return f;
  try {
    return Response.json(await previsualizarExcel(session.organizationId, f.data, f.p));
  } catch (e) {
    return respuestaDeError(e);
  }
});
