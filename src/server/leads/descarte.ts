import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { moveLeadToStage } from "@/server/leads/stage-history";

/**
 * 175 — Desaguar los que nunca arrancaron.
 *
 * Cerritos acumulaba 644 tratos en la primera etapa, 635 de ellos sin que la
 * familia volviera a escribir. El dueño: «no quiero que se me acumule ahí;
 * todo tiene que poder procesarse para que los datos sean reales».
 *
 * No es un juicio comercial —el agente tiene prohibido mandar a Perdido por su
 * cuenta, y está bien— sino la constatación de un hecho: escribió una vez hace
 * más de un mes y no volvió. Por eso el autor del movimiento es `sistema` y el
 * motivo es «nunca contestó», que ya existía en el producto.
 *
 * Mover a una etapa perdida NO le reporta nada a Meta: `reportStageChange`
 * solo emite para la etapa ganada o la que el negocio marcó como calificada.
 * Comprobado antes de construir esto.
 */

/** Cuántos días de silencio hacen falta. Un mes: a los siete, uno está de viaje. */
export const DIAS_PARA_DESCARTAR = 30;

export type CandidatoADescartar = {
  leadId: string;
  contactId: string;
  name: string | null;
  /** Días desde que escribió por última y única vez. */
  dias: number;
  /** Si ya se le mandó una plantilla alguna vez (un reenganche, típicamente). */
  seLeEscribio: boolean;
};

/** La primera etapa abierta del tablero: donde se amontonan los que no arrancan. */
async function primeraEtapaAbierta(organizationId: string) {
  const filas = await getDb()
    .select({ id: schema.pipelineStage.id, name: schema.pipelineStage.name })
    .from(schema.pipelineStage)
    .where(
      scoped(
        schema.pipelineStage.organizationId,
        organizationId,
        eq(schema.pipelineStage.kind, "open")
      )
    )
    .orderBy(asc(schema.pipelineStage.position))
    .limit(1);
  return filas[0] ?? null;
}

export async function etapaDeDescarte(organizationId: string) {
  const filas = await getDb()
    .select({ id: schema.pipelineStage.id, name: schema.pipelineStage.name })
    .from(schema.pipelineStage)
    .where(
      scoped(
        schema.pipelineStage.organizationId,
        organizationId,
        eq(schema.pipelineStage.kind, "lost")
      )
    )
    .orderBy(asc(schema.pipelineStage.position))
    .limit(1);
  return filas[0] ?? null;
}

/**
 * Los que cumplen las tres condiciones duras: siguen en la primera etapa,
 * mandaron UN SOLO mensaje en su vida, y ese mensaje es de hace más de un mes.
 *
 * La cuarta que se habló —«solo si ya se intentó reengancharlos»— no quedó
 * como filtro: con el «o pasaron los 30 días» que la acompañaba no excluía a
 * nadie, y aplicada sola nunca descartaría nada mientras nadie reenganche. En
 * su lugar cada fila dice si se le escribió o no, y quien confirma decide
 * viéndolo.
 */
export async function candidatosADescartar(
  organizationId: string,
  dias: number = DIAS_PARA_DESCARTAR
): Promise<CandidatoADescartar[]> {
  const primera = await primeraEtapaAbierta(organizationId);
  if (!primera) return [];
  const corte = new Date(Date.now() - dias * 86_400_000);

  const entrantes = sql<number>`(
    select count(*) from ${schema.message} m
    where m.conversation_id = ${schema.conversation.id} and m.direction = 'in'
  )`;
  const plantillas = sql<number>`(
    select count(*) from ${schema.message} m
    where m.conversation_id = ${schema.conversation.id}
      and m.direction = 'out' and m.type = 'template'
  )`;

  const filas = await getDb()
    .select({
      leadId: schema.lead.id,
      contactId: schema.contact.id,
      name: schema.contact.name,
      ultimo: schema.conversation.lastInboundAt,
      plantillas,
    })
    .from(schema.lead)
    .innerJoin(schema.contact, eq(schema.contact.id, schema.lead.contactId))
    .innerJoin(
      schema.conversation,
      and(
        eq(schema.conversation.contactId, schema.lead.contactId),
        eq(schema.conversation.isTest, false)
      )!
    )
    .where(
      scoped(
        schema.lead.organizationId,
        organizationId,
        eq(schema.lead.stageId, primera.id),
        sql`${schema.contact.archivedAt} is null`,
        // Un solo mensaje en toda su vida: escribió y desapareció. Con dos ya
        // hubo ida y vuelta, y eso no es un curioso.
        sql`${entrantes} = 1`,
        sql`${schema.conversation.lastInboundAt} < ${corte.toISOString()}::timestamp`
      )
    )
    .orderBy(asc(schema.conversation.lastInboundAt));

  const ahora = Date.now();
  return filas.map((f) => ({
    leadId: f.leadId,
    contactId: f.contactId,
    name: f.name,
    dias: f.ultimo
      ? Math.floor((ahora - f.ultimo.getTime()) / 86_400_000)
      : dias,
    seLeEscribio: Number(f.plantillas) > 0,
  }));
}

/**
 * Los descarta. Devuelve cuántos se movieron de verdad.
 *
 * Uno por uno y cada uno en su try: con 635 tratos, que uno falle no puede
 * dejar el trabajo a medias ni tumbar la operación. Los que no salgan quedan
 * donde estaban y aparecen en la próxima lista.
 */
export async function descartar(
  organizationId: string,
  leadIds: string[],
  actorUserId: string | null
): Promise<{ movidos: number; fallaron: number }> {
  const destino = await etapaDeDescarte(organizationId);
  if (!destino) return { movidos: 0, fallaron: leadIds.length };

  let movidos = 0;
  let fallaron = 0;
  for (const leadId of leadIds) {
    try {
      const r = await moveLeadToStage({
        organizationId,
        leadId,
        toStageId: destino.id,
        actorUserId,
        // `sistema`: no lo decidió una persona lead por lead, lo decidió un
        // criterio. Queda escrito en la bitácora de etapas de cada trato.
        source: "sistema",
        lossReason: "nunca_contesto",
      });
      if (r.ok) movidos += 1;
      else fallaron += 1;
    } catch {
      fallaron += 1;
    }
  }
  return { movidos, fallaron };
}
