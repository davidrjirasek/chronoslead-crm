/**
 * 166 — Los archivos que el negocio reparte: listar y subir.
 *
 * Detrás de `canConfigure` —propietario o administrador— y no de un permiso
 * nuevo: la subida vive en Ajustes y la cuida la misma puerta que ya cuida
 * Ajustes. Decisión del dueño (5-dic-2026). Quien atiende la bandeja no tiene
 * por qué poder cambiar lo que el agente reparte.
 */
import { canConfigure } from "@/lib/auth/roles";
import { apiError, withAuth } from "@/lib/api";
import {
  ArchivoError,
  crearArchivo,
  listarArchivos,
} from "@/server/archivos/catalogo";
import { MediaValidationError } from "@/server/whatsapp/media";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (session) => {
  const archivos = await listarArchivos(session.organizationId);
  return Response.json({ archivos });
});

/** Multipart: `file` (binario) + `nombre` (el que va a usar el agente). */
export const POST = withAuth(async (session, req: Request) => {
  if (!canConfigure(session.role)) {
    return apiError(
      403,
      "forbidden",
      "Solo el propietario o un administrador puede cargar archivos"
    );
  }

  const form = await req.formData().catch(() => null);
  if (!form) return apiError(400, "invalid", "Se esperaba multipart/form-data");

  const file = form.get("file");
  if (!(file instanceof File)) {
    return apiError(422, "invalid", "Falta el archivo (campo `file`)");
  }
  const nombreRaw = form.get("nombre");
  const nombre = typeof nombreRaw === "string" ? nombreRaw.trim() : "";
  if (!nombre) {
    return apiError(
      422,
      "invalid",
      "Poné un nombre para el archivo: es el que va a usar el agente cuando alguien lo pida"
    );
  }

  try {
    const archivo = await crearArchivo({
      organizationId: session.organizationId,
      nombre: nombre.slice(0, 120),
      data: Buffer.from(await file.arrayBuffer()),
      mimeType: file.type || "application/octet-stream",
      fileName: file.name || undefined,
    });
    return Response.json({ archivo }, { status: 201 });
  } catch (err) {
    if (err instanceof MediaValidationError) {
      return apiError(
        err.code === "too_large" ? 413 : 415,
        err.code,
        err.message
      );
    }
    if (err instanceof ArchivoError) {
      return apiError(err.code === "nombre_repetido" ? 409 : 422, err.code, err.message);
    }
    throw err;
  }
});
