/**
 * 166 — Quitar un archivo del catálogo del negocio.
 *
 * Borra la fila Y los bytes: un archivo que desaparece de la lista pero sigue
 * en el volumen es una fuga silenciosa. Misma puerta que la subida.
 */
import { canConfigure } from "@/lib/auth/roles";
import { apiError, withAuth } from "@/lib/api";
import { borrarArchivo } from "@/server/archivos/catalogo";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export const DELETE = withAuth(async (session, _req: Request, ctx: Params) => {
  if (!canConfigure(session.role)) {
    return apiError(
      403,
      "forbidden",
      "Solo el propietario o un administrador puede quitar archivos"
    );
  }
  const { id } = await ctx.params;
  const borrado = await borrarArchivo(session.organizationId, id);
  if (!borrado) return apiError(404, "not_found", "Archivo no encontrado");
  return Response.json({ ok: true });
});
