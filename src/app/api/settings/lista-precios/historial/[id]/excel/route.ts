/** 167 — El Excel original de una carga, tal como se subió. */
import { apiError, withAuth } from "@/lib/api";
import { puerta } from "@/server/lista-precios/http";
import { excelDeCarga } from "@/server/lista-precios/store";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (session, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const g = puerta(session);
  if (g) return g;
  const { id } = await ctx.params;
  const excel = await excelDeCarga(session.organizationId, id);
  if (!excel) return apiError(404, "not_found", "Esa carga no tiene Excel (o no existe)");
  const nombre = excel.fileName.replace(/[^\w.() -]/g, "_");
  return new Response(new Uint8Array(excel.data), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Content-Length": String(excel.data.byteLength),
    },
  });
});
