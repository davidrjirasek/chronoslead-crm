/**
 * 166 — El puente para mandar adjuntos por un número conectado por Zernio.
 *
 * EL PROBLEMA QUE RESUELVE: Zernio manda adjuntos por URL pública y los
 * nuestros viven en el volumen local, así que hasta ahora el CRM no podía
 * enviar NINGÚN archivo por esos números —ni el agente ni el operador— y lo
 * decía con un mensaje (spec 139). Eso dejaba sin la función justo a los
 * clientes de Coexistencia, que son los que siguen usando su número en el
 * teléfono.
 *
 * CÓMO LO RESUELVE: se suben los bytes al almacenamiento de la PROPIA Zernio,
 * que devuelve una URL pública, y se manda esa URL. No se abre ninguna
 * superficie pública nueva en el CRM: el archivo no queda servido desde
 * nuestro dominio ni accesible por una ruta adivinable.
 */
import { MetaApiError } from "@/lib/meta/client";
import { ZERNIO_BASE, zernioFetch } from "@/server/zernio/index";

type Presignado = { uploadUrl: string; publicUrl: string };

/**
 * Sube un archivo al almacenamiento temporal de Zernio y devuelve su URL
 * pública. Dos pasos: pedir el permiso de subida y escribir los bytes.
 *
 * El almacenamiento es temporal (unos días). No se guarda la URL para
 * reusarla: cuando venciera, el envío fallaría sin que nada lo avise, y
 * volver a subir cuesta una llamada.
 */
export async function subirAdjuntoAZernio(input: {
  token: string;
  data: Buffer;
  mimeType: string;
  fileName: string;
}): Promise<string> {
  const res = (await zernioFetch("/media/presign", {
    method: "POST",
    token: input.token,
    timeoutMs: 20_000,
    body: { filename: input.fileName, contentType: input.mimeType },
  })) as Partial<Presignado> & { data?: Partial<Presignado> };

  const presignado = res.data ?? res;
  const uploadUrl = presignado.uploadUrl;
  const publicUrl = presignado.publicUrl;
  if (!uploadUrl || !publicUrl) {
    throw new MetaApiError("Zernio no devolvió una URL para subir el archivo", {
      status: 502,
      details: res,
    });
  }

  let subida: Response;
  try {
    subida = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": input.mimeType },
      body: new Uint8Array(input.data),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (cause) {
    throw new MetaApiError("No se pudo subir el archivo a Zernio", {
      status: 0,
      details: cause,
    });
  }
  if (!subida.ok) {
    throw new MetaApiError(
      `Zernio rechazó la subida del archivo (${subida.status})`,
      { status: subida.status }
    );
  }
  return publicUrl;
}

/**
 * Manda un adjunto a una conversación de Zernio por su URL pública.
 *
 * `message` viaja como pie del adjunto: en WhatsApp el texto y el archivo van
 * en el MISMO mensaje, y mandarlos separados haría llegar dos notificaciones
 * donde el negocio quiere una.
 */
export async function enviarAdjuntoZernio(input: {
  token: string;
  accountId: string | null;
  conversationId: string;
  attachmentUrl: string;
  /** Cómo lo tiene que tratar WhatsApp. Un documento va como `file`. */
  attachmentType: "image" | "video" | "audio" | "file";
  /**
   * El nombre que ve quien lo recibe.
   *
   * Sin esto WhatsApp muestra «Sin título» aunque la URL termine en el nombre
   * correcto: el nombre viaja en el cuerpo, no se deduce del enlace. Pasó en
   * el primer envío real y por eso está escrito acá.
   */
  attachmentName?: string;
  caption?: string;
  idempotencyKey?: string;
}): Promise<{ platformMessageId: string }> {
  const body: Record<string, unknown> = {
    accountId: input.accountId,
    attachmentUrl: input.attachmentUrl,
    attachmentType: input.attachmentType,
  };
  if (input.attachmentType === "file" && input.attachmentName) {
    body.attachmentName = input.attachmentName;
  }
  if (input.caption) body.message = input.caption;

  const res = await zernioFetch(
    `/inbox/conversations/${encodeURIComponent(input.conversationId)}/messages`,
    {
      method: "POST",
      token: input.token,
      body,
      ...(input.idempotencyKey
        ? { headers: { "Idempotency-Key": input.idempotencyKey } }
        : {}),
    }
  );

  const id =
    (res as { data?: { messageId?: string } }).data?.messageId ??
    (res as { message?: { id?: string }; id?: string }).message?.id ??
    (res as { id?: string }).id ??
    `zernio_${Date.now()}`;
  return { platformMessageId: String(id) };
}

/** Expuesto para las pruebas: la base contra la que se habla. */
export const BASE_DE_ZERNIO = ZERNIO_BASE;
