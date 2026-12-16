/** 167 — Aplicar el Excel: historial + conocimiento del agente, en una transacción. */
import { withAuth } from "@/lib/api";
import { leerFormulario, puerta, respuestaDeError } from "@/server/lista-precios/http";
import { aplicarExcel, etiquetaDeUsuario } from "@/server/lista-precios/store";

export const dynamic = "force-dynamic";

export const POST = withAuth(async (session, req: Request) => {
  const g = puerta(session);
  if (g) return g;
  const f = await leerFormulario(req);
  if (f instanceof Response) return f;
  try {
    const actor = { userId: session.userId, etiqueta: await etiquetaDeUsuario(session.userId) };
    const carga = await aplicarExcel(session.organizationId, actor, { data: f.data, fileName: f.fileName }, f.p);
    return Response.json({ carga }, { status: 201 });
  } catch (e) {
    return respuestaDeError(e);
  }
});
