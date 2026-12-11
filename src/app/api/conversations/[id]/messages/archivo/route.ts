/**
 * 166 — Enviar a una conversación un archivo YA cargado en Ajustes.
 *
 * El clip del compositor sube desde el dispositivo de quien atiende: sirve
 * para algo puntual, pero obliga a tener el archivo encima. Esto es lo otro:
 * el catálogo se carga UNA vez y cualquiera del equipo lo manda desde donde
 * esté, sin tenerlo en su computadora ni en su teléfono.
 *
 * No pide `canConfigure`: mandar un archivo que el negocio ya aprobó es
 * atender la bandeja, no configurar. Cargarlo sí requiere Ajustes.
 */
import { apiError, parseBody, withAuth } from "@/lib/api";
import { z } from "zod";
import { assetDeArchivo } from "@/server/archivos/catalogo";
import { getConversation } from "@/server/inbox/queries";
import { SendError, sendMediaMessage } from "@/server/inbox/send";
import { MediaValidationError, readMediaFile } from "@/server/whatsapp/media";

export const dynamic = "force-dynamic";

/** Mismo mapeo que las otras rutas de envío: cada una declara el suyo. */
const SEND_ERROR_STATUS: Record<SendError["code"], number> = {
  sandbox_violation: 403,
  not_connected: 409,
  reconnect_required: 409,
  window_closed: 409,
  message_limit: 409,
  text_too_long: 422,
  meta_error: 422,
  meta_unavailable: 503,
  upload_failed: 502,
};

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  archivoId: z.string().min(1),
  caption: z.string().trim().max(1024).optional(),
});

export const POST = withAuth(async (session, req: Request, ctx: Params) => {
  const { id } = await ctx.params;
  const conv = await getConversation(session.organizationId, id);
  if (!conv) return apiError(404, "not_found", "Conversación no encontrada");

  const body = await parseBody(req, bodySchema);
  if (!body.ok) return body.response;

  // Acotado a la organización de la sesión: un archivo de otro cliente no se
  // encuentra ni poniendo su id exacto.
  const asset = await assetDeArchivo(
    session.organizationId,
    body.data.archivoId
  );
  if (!asset) return apiError(404, "not_found", "Archivo no encontrado");

  let data: Buffer;
  try {
    data = await readMediaFile(session.organizationId, asset.assetId);
  } catch {
    // La fila existe pero los bytes no: se avisa en vez de mandar un vacío.
    return apiError(
      410,
      "archivo_perdido",
      "El archivo ya no está en el servidor. Volvé a cargarlo en Ajustes → Archivos"
    );
  }

  try {
    const result = await sendMediaMessage({
      conversationId: id,
      organizationId: session.organizationId,
      file: {
        data,
        mimeType: asset.mimeType ?? "application/octet-stream",
        fileName: asset.fileName ?? undefined,
      },
      caption: body.data.caption,
    });
    return Response.json({ messageId: result.messageId }, { status: 201 });
  } catch (err) {
    if (err instanceof MediaValidationError) {
      return apiError(
        err.code === "too_large" ? 413 : 415,
        err.code,
        err.message
      );
    }
    if (err instanceof SendError) {
      return apiError(SEND_ERROR_STATUS[err.code], err.code, err.message);
    }
    throw err;
  }
});
