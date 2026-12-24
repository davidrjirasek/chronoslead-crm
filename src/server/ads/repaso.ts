import { and, eq, gte, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { scoped } from "@/lib/db/tenant";
import { todayInTz } from "@/lib/time/slots";

/**
 * 174 — El repaso semanal: recordarle a quien corresponde lo que no cargó.
 *
 * Pedido del dueño el 23-dic-2026: que el sistema no dependa de que alguien
 * se acuerde. Dos avisos distintos, a dos personas distintas:
 *
 *  - **Citas sin cerrar** → a quien atiende (el número de avisos del negocio).
 *    «Hubo entrevistas y nadie marcó qué pasó.»
 *  - **Inversión sin cargar** → al responsable designado. «Entró tráfico de
 *    anuncio y este mes no tiene inversión.»
 *
 * Dos reglas que los hacen soportables:
 *
 * 1. **Solo si corresponde.** Sin tráfico de anuncio no se recuerda la
 *    inversión; sin citas vencidas no se recuerdan las citas. Avisar de algo
 *    que no pasó enseña a ignorar los avisos, y entonces el día que importe
 *    tampoco se lee.
 * 2. **Una vez por semana.** La marca va ANTES del envío y la unicidad la
 *    impone la base, igual que en la 142: un reinicio o una segunda réplica
 *    no duplican.
 */

/** Cuántos días se le dan a una cita antes de reclamarla. */
export const GRACIA_DIAS = 2;

/** La semana ISO de una fecha: «2026-W52». Un repaso por semana. */
export function semanaDe(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  // Jueves de esa semana: define el año ISO sin casos raros de fin de año.
  const dia = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - dia + 3);
  const primerJueves = new Date(Date.UTC(x.getUTCFullYear(), 0, 4));
  const pd = (primerJueves.getUTCDay() + 6) % 7;
  primerJueves.setUTCDate(primerJueves.getUTCDate() - pd + 3);
  const semana =
    1 + Math.round((x.getTime() - primerJueves.getTime()) / (7 * 86_400_000));
  return `${x.getUTCFullYear()}-W${String(semana).padStart(2, "0")}`;
}

/**
 * Reserva el envío. `false` = ya se mandó esta semana (o lo está mandando
 * otra réplica) y no hay nada que hacer.
 */
export async function reservarRepaso(
  organizationId: string,
  kind: "citas" | "inversion",
  periodo: string
): Promise<boolean> {
  const filas = await getDb()
    .insert(schema.repasoEnviado)
    .values({ id: newId("repasoEnviado"), organizationId, kind, periodo })
    .onConflictDoNothing()
    .returning({ id: schema.repasoEnviado.id });
  return filas.length > 0;
}

/**
 * Suelta la reserva. Se usa cuando el envío NO salió: con la marca puesta,
 * un fallo de red dejaría al cliente sin su repaso durante toda la semana, y
 * perder el aviso es peor que mandarlo dos veces.
 */
export async function liberarRepaso(
  organizationId: string,
  kind: "citas" | "inversion",
  periodo: string
): Promise<void> {
  await getDb()
    .delete(schema.repasoEnviado)
    .where(
      and(
        eq(schema.repasoEnviado.organizationId, organizationId),
        eq(schema.repasoEnviado.kind, kind),
        eq(schema.repasoEnviado.periodo, periodo)
      )
    );
}

/** Cuántas entrevistas pasaron hace más de la gracia y siguen sin desenlace. */
export async function citasSinCerrar(
  organizationId: string,
  ahora: Date = new Date()
): Promise<number> {
  const corte = new Date(ahora.getTime() - GRACIA_DIAS * 86_400_000);
  const filas = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.booking)
    .where(
      scoped(
        schema.booking.organizationId,
        organizationId,
        eq(schema.booking.kind, "session"),
        eq(schema.booking.status, "agendada"),
        eq(schema.booking.isTest, false),
        lt(schema.booking.scheduledAt, corte)
      )
    );
  return filas[0]?.n ?? 0;
}

/**
 * ¿Entró tráfico de anuncio este mes y no hay inversión que lo cubra?
 *
 * Mira el mes del negocio, no los últimos 30 días: la inversión se carga por
 * mes y comparar contra una ventana móvil daría un hueco distinto cada día.
 */
export async function inversionSinCargar(
  organizationId: string,
  timezone: string,
  ahora: Date = new Date()
): Promise<{ falta: boolean; conversaciones: number; mes: string }> {
  const hoy = todayInTz(ahora, timezone);
  const mes = hoy.slice(0, 7);
  const primero = `${mes}-01`;

  const [convs, spend] = await Promise.all([
    getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.adAttribution)
      .innerJoin(
        schema.conversation,
        eq(schema.conversation.id, schema.adAttribution.conversationId)
      )
      .where(
        scoped(
          schema.adAttribution.organizationId,
          organizationId,
          eq(schema.conversation.isTest, false),
          gte(schema.adAttribution.createdAt, new Date(`${primero}T00:00:00Z`))
        )
      ),
    getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.adSpend)
      .where(
        and(
          eq(schema.adSpend.organizationId, organizationId),
          sql`${schema.adSpend.startDay} <= ${hoy}`,
          sql`(${schema.adSpend.endDay} is null or ${schema.adSpend.endDay} >= ${primero})`
        )
      ),
  ]);

  const conversaciones = convs[0]?.n ?? 0;
  const cargas = spend[0]?.n ?? 0;
  return { falta: conversaciones > 0 && cargas === 0, conversaciones, mes };
}

/**
 * PURA: la línea que va dentro de la plantilla.
 *
 * Una sola línea y sin saltos: Meta rechaza un valor de variable con saltos
 * de línea, y un rechazo no produce un aviso feo sino NINGÚN aviso.
 */
export function lineaDeCitas(n: number): string {
  // Cláusula, no frase suelta: el texto fijo de la plantilla la envuelve
  // («Hola Samantha: quedaron 5 entrevistas sin cerrar en ChronosLead»).
  return n === 1 ? "quedó 1 entrevista" : `quedaron ${n} entrevistas`;
}

export function lineaDeInversion(conversaciones: number): string {
  // Igual que arriba: el «este mes» y el resto los pone la plantilla.
  return conversaciones === 1
    ? "llegó 1 conversación por anuncio"
    : `llegaron ${conversaciones} conversaciones por anuncio`;
}
