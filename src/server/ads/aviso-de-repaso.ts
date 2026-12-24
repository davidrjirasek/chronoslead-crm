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
 * **Una plantilla por propósito, no una genérica.** La primera versión decía
 * «quedó algo sin cargar» y servía para los dos avisos; el dueño lo frenó, y
 * tenía razón: un mensaje vago se ignora. Quien pauta y quien atiende tienen
 * trabajos distintos, y el texto fijo tiene que decirle a cada uno qué hacer
 * y dónde. Cuesta una aprobación más por cliente y lo vale.
 *
 * Si una está aprobada y la otra no, la aprobada igual sale: se decide por
 * tipo, no todo o nada.
 *
 * Cuerpos que hay que dar de alta en Meta (UTILITY, español):
 *
 * `repaso_inversion_pendiente`
 *   Hola {{1}}: este mes {{2}} y la inversión en pauta todavía no está
 *   cargada.
 *
 *   Sin ese dato, Resultados no puede calcular el retorno. Se carga en
 *   Ajustes → Anuncios de ChronosLead.
 *
 * `repaso_citas_sin_cerrar`
 *   Hola {{1}}: {{2}} sin cerrar en ChronosLead.
 *
 *   Entrá a Citas y marcá si la persona asistió y cómo terminó. Con eso
 *   Resultados puede medir la asistencia y lo que dejó la pauta.
 *
 * Dos reglas de Meta que condicionan la forma: el cuerpo no puede empezar ni
 * terminar en variable —por eso «Hola » delante y el cierre fijo— y el VALOR
 * de una variable no admite saltos de línea, por eso cada dato va en una
 * sola línea.
 */
export const PLANTILLA_POR_TIPO = {
  inversion: "repaso_inversion_pendiente",
  citas: "repaso_citas_sin_cerrar",
} as const;

export type TipoDeRepaso = keyof typeof PLANTILLA_POR_TIPO;

/** Lo que Meta rechaza dentro del valor de una variable. */
const PROHIBIDO = /[\n\r\t]+| {3,}/g;

/** Una línea limpia: un salto de línea no da un aviso feo, da NINGÚN aviso. */
export function lineaLimpia(texto: string, tope = 200): string {
  const plano = texto.replace(PROHIBIDO, " ").trim();
  return plano.length <= tope ? plano : `${plano.slice(0, tope - 1).trimEnd()}…`;
}

export async function plantillaDeRepaso(
  organizationId: string,
  tipo: TipoDeRepaso
): Promise<string | null> {
  const filas = await getDb()
    .select({ id: schema.template.id })
    .from(schema.template)
    .where(
      scoped(
        schema.template.organizationId,
        organizationId,
        and(
          eq(schema.template.name, PLANTILLA_POR_TIPO[tipo]),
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
