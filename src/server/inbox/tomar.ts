/**
 * 180 — Tomar una conversación sin que nadie la haya derivado.
 *
 * Los vendedores de Blulory miran la bandeja como vigías: cuando ven que hace
 * falta, entran y contestan aunque Blu no haya escalado. Hasta ahora «La tomo
 * yo» solo aparecía con una derivación, y una respuesta escrita desde el CRM
 * no dejaba rastro de quién la escribió: «Mías» y «Tomadas por» (178) no la
 * contaban. Dos consecuencias prácticas: el vendedor no la encontraba después,
 * y el gerente no veía que la había atendido.
 *
 * Regla: la primera persona que escribe desde el CRM en una conversación que
 * nadie tiene, la toma. Si ya la tiene otro, no se le quita: quitársela en
 * silencio sería peor que el problema que esto arregla.
 */
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { publish } from "@/server/events/bus";
import { getConversation, serializeConversation, updateConversation } from "@/server/inbox/queries";

/** El nombre con el que se firma la conversación. Nunca viene del cliente. */
export async function nombreDeUsuario(userId: string): Promise<string> {
  const filas = await getDb()
    .select({ name: schema.user.name })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1);
  // Un usuario sin nombre es raro, pero «alguien del equipo» dice más que
  // dejar el campo vacío: lo que importa es que alguien la tomó.
  return filas[0]?.name?.trim() || "alguien del equipo";
}

/**
 * Si nadie tiene la conversación, la toma `userId` y avisa a la bandeja.
 * Devuelve true si la tomó. Nunca falla hacia afuera: tomarla es un rastro,
 * y un rastro no puede hacer fallar el envío que lo originó.
 */
export async function tomarSiNadieLaTiene(
  organizationId: string,
  conversationId: string,
  userId: string
): Promise<boolean> {
  try {
    const actual = await getConversation(organizationId, conversationId);
    if (!actual || actual.conversation.takenBy) return false;
    await updateConversation(organizationId, conversationId, {
      tomar: { userId, nombre: await nombreDeUsuario(userId) },
    });
    const row = await getConversation(organizationId, conversationId);
    if (row) {
      publish(organizationId, {
        type: "conversation.updated",
        data: {
          conversation: serializeConversation(row.conversation, row.contact, null, null, row.anuncio),
        },
      });
    }
    return true;
  } catch (err) {
    console.warn("[inbox] no se pudo marcar quién tomó la conversación:", err instanceof Error ? err.message : err);
    return false;
  }
}
