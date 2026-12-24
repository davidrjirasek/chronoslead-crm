import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { normalizeMx } from "@/lib/meta/client";
import { getOrCreateContactByIdentity } from "@/server/inbox/identity";
import { getOrCreateConversation } from "@/server/inbox/ingest";
import { sendTemplate } from "@/server/whatsapp/templates";

/**
 * 174 — El envío del repaso semanal por WhatsApp.
 *
 * Una sola plantilla para los dos avisos. El texto fijo dice que algo quedó
 * sin cargar; la variable dice QUÉ, en una línea. Así se pide una sola
 * aprobación por cliente en vez de dos, y cada persona recibe solo lo suyo
 * —mandarle a quien atiende un renglón sobre la pauta sería ruido—.
 *
 * Cuerpo que hay que dar de alta en Meta (UTILITY, español):
 *
 *   Hola {{1}}: en ChronosLead quedó algo sin cargar.
 *
 *   {{2}}
 *
 *   Entrá al CRM y completalo. Con eso Resultados puede mostrar cuánto se
 *   invirtió y cuánto se ganó.
 *
 * Dos reglas de Meta que condicionan la forma: el cuerpo no puede empezar ni
 * terminar en variable —por eso «Hola » delante y el cierre fijo— y el VALOR
 * de una variable no admite saltos de línea, por eso el resumen va en una
 * sola línea.
 */
export const PLANTILLA_REPASO = "repaso_pendientes_equipo";

/** Lo que Meta rechaza dentro del valor de una variable. */
const PROHIBIDO = /[\n\r\t]+| {3,}/g;

/** Una línea limpia: un salto de línea no da un aviso feo, da NINGÚN aviso. */
export function lineaLimpia(texto: string, tope = 200): string {
  const plano = texto.replace(PROHIBIDO, " ").trim();
  return plano.length <= tope ? plano : `${plano.slice(0, tope - 1).trimEnd()}…`;
}

export async function plantillaDeRepaso(
  organizationId: string
): Promise<string | null> {
  const filas = await getDb()
    .select({ id: schema.template.id })
    .from(schema.template)
    .where(
      scoped(
        schema.template.organizationId,
        organizationId,
        and(
          eq(schema.template.name, PLANTILLA_REPASO),
          eq(schema.template.status, "approved")
        )!
      )
    )
    .limit(1);
  return filas[0]?.id ?? null;
}

/**
 * Manda el repaso a UNA persona. Devuelve si salió.
 *
 * Sin plantilla aprobada no se manda y no se rompe nada: el aviso en pantalla
 * sigue estando, y el día que Meta apruebe esto se enciende solo. Por eso el
 * barrido reserva la marca solo cuando el envío sale.
 */
export async function avisarRepaso(opts: {
  organizationId: string;
  telefono: string;
  nombre: string | null;
  linea: string;
  plantillaId: string;
}): Promise<boolean> {
  const digitos = opts.telefono.replace(/\D/g, "");
  if (digitos.length < 8) return false;
  const plantillaId = opts.plantillaId;

  try {
    const telefono = normalizeMx(digitos);
    const destino = await getOrCreateContactByIdentity(opts.organizationId, {
      identity: telefono,
      phone: telefono,
      waUserId: null,
      profileName: opts.nombre,
      channel: "whatsapp",
    });
    const conversacion = await getOrCreateConversation(
      opts.organizationId,
      destino.contact.id
    );
    await sendTemplate({
      organizationId: opts.organizationId,
      conversationId: conversacion.id,
      templateId: plantillaId,
      variables: [opts.nombre?.trim() || "equipo", lineaLimpia(opts.linea)],
    });
    return true;
  } catch (err) {
    // Un repaso que falla jamás puede tumbar el barrido ni el proceso.
    console.error(`[repaso] ${opts.organizationId}: no salió — ${err}`);
    return false;
  }
}
