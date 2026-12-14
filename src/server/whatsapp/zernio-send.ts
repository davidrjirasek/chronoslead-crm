import type { ZernioWhatsapp } from "@/server/whatsapp/credentials";
import { sendZernioMessage } from "@/server/zernio";
import {
  enviarAdjuntoZernio,
  subirAdjuntoAZernio,
} from "@/server/zernio/adjuntos";
import { MetaApiError } from "@/lib/meta/client";
import { kindFromMime } from "@/server/whatsapp/media";

/**
 * 139 — Frontera de salida de WhatsApp cuando el transporte es Zernio
 * (Constitución II: todo request a una plataforma pasa por un único módulo).
 *
 * El transporte nativo arma un payload de la Graph API y lo manda a
 * `/{phone_number_id}/messages` con el `to` del cliente. Zernio es
 * conversation-centric: se responde DENTRO de la conversación, con el
 * `conversationId` opaco que guardó la ingesta y que viaja en `threadRef`.
 *
 * La ventana de 24 h y el límite de longitud se comprueban antes, en
 * `prepareSend` (`src/server/inbox/send.ts`): aquí ya solo se envía.
 */

export type ZernioWhatsappSendResult = { platformMessageId: string };

export async function sendZernioWhatsappText(input: {
  credentials: ZernioWhatsapp;
  threadRef: string | null;
  text: string;
}): Promise<ZernioWhatsappSendResult> {
  return sendZernioMessage({
    token: input.credentials.token,
    accountId: input.credentials.accountRef,
    conversationId: input.threadRef,
    text: input.text,
  });
}

/**
 * 166 — Envía un adjunto por un número conectado por Zernio.
 *
 * Son DOS pasos y no uno porque Zernio manda adjuntos por URL pública: los
 * bytes se suben a su propio almacenamiento y se envía esa URL. No se expone
 * nada desde el dominio del CRM.
 *
 * Hasta la 166 este camino no existía y el CRM contestaba «este número todavía
 * no envía adjuntos», lo que dejaba sin la función justo a los clientes de
 * Coexistencia — los que siguen usando su número en el teléfono.
 */
export async function sendZernioWhatsappMedia(input: {
  credentials: ZernioWhatsapp;
  threadRef: string | null;
  file: { data: Buffer; mimeType: string; fileName?: string };
  caption?: string;
  idempotencyKey?: string;
}): Promise<ZernioWhatsappSendResult> {
  if (!input.threadRef) {
    throw new MetaApiError(
      "La conversación no tiene referencia de hilo en Zernio",
      { status: 400 }
    );
  }
  const nombre = input.file.fileName ?? "archivo";
  const attachmentUrl = await subirAdjuntoAZernio({
    token: input.credentials.token,
    data: input.file.data,
    mimeType: input.file.mimeType,
    fileName: nombre,
  });
  /**
   * El tipo que espera Zernio no es el nuestro: un documento va como `file`.
   * Sin tipo explícito asume `file`, pero decirlo evita que una imagen o un
   * audio lleguen como adjunto genérico en vez de verse en el chat.
   */
  const kind = kindFromMime(input.file.mimeType);
  const attachmentType = kind === "document" ? "file" : kind;
  return enviarAdjuntoZernio({
    token: input.credentials.token,
    accountId: input.credentials.accountRef,
    conversationId: input.threadRef,
    attachmentUrl,
    attachmentType,
    // Solo lo mira cuando es documento, pero se manda siempre: es el nombre
    // que ve quien lo recibe, y sin él WhatsApp muestra «Sin título».
    attachmentName: nombre,
    caption: input.caption,
    idempotencyKey: input.idempotencyKey,
  });
}
