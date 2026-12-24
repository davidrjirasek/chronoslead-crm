import { asc, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { scoped } from "@/lib/db/tenant";

/**
 * 174 — La inversión en pauta, cargada a mano.
 *
 * La spec 019 dejó el gasto fuera de Resultados a propósito, porque pedía la
 * API de Marketing de Meta. Esto lo trae sin terceros: quien pauta anota
 * cuánto puso y desde cuándo, y Resultados ya puede poner lo invertido al
 * lado de lo ganado.
 *
 * Nada acá adivina. Si no hay filas, no hay inversión — y el tablero lo dice
 * en vez de mostrar un retorno calculado sobre un hueco.
 */

export type FilaDeInversion = {
  id: string;
  startDay: string;
  endDay: string | null;
  amountCents: number;
  currency: string;
  note: string | null;
  loadedByUserId: string | null;
  /** El nombre de quien la cargó, para que la tabla no muestre un id. */
  loadedByName: string | null;
};

/** Las filas de este negocio, de la más reciente a la más vieja. */
export async function listarInversion(
  organizationId: string
): Promise<FilaDeInversion[]> {
  const rows = await getDb()
    .select({
      s: schema.adSpend,
      nombre: schema.user.name,
    })
    .from(schema.adSpend)
    .leftJoin(schema.user, eq(schema.user.id, schema.adSpend.loadedByUserId))
    .where(scoped(schema.adSpend.organizationId, organizationId))
    .orderBy(desc(schema.adSpend.startDay), desc(schema.adSpend.createdAt));

  return rows.map(({ s, nombre }) => ({
    id: s.id,
    startDay: s.startDay,
    endDay: s.endDay,
    amountCents: s.amountCents,
    currency: s.currency,
    note: s.note,
    loadedByUserId: s.loadedByUserId,
    loadedByName: nombre,
  }));
}

export async function agregarInversion(input: {
  organizationId: string;
  startDay: string;
  endDay: string | null;
  amountCents: number;
  currency: string;
  note: string | null;
  loadedByUserId: string;
}): Promise<{ id: string }> {
  const id = newId("adSpend");
  await getDb().insert(schema.adSpend).values({
    id,
    organizationId: input.organizationId,
    startDay: input.startDay,
    endDay: input.endDay,
    amountCents: input.amountCents,
    currency: input.currency,
    note: input.note,
    loadedByUserId: input.loadedByUserId,
  });
  return { id };
}

export async function borrarInversion(
  organizationId: string,
  id: string
): Promise<boolean> {
  const borradas = await getDb()
    .delete(schema.adSpend)
    .where(scoped(schema.adSpend.organizationId, organizationId, eq(schema.adSpend.id, id)))
    .returning({ id: schema.adSpend.id });
  return borradas.length > 0;
}

/**
 * Lo invertido que PISA un periodo, en centavos.
 *
 * Una fila cuenta si su periodo se cruza con el consultado. No se prorratea:
 * el dueño carga «del 1 al 31 puse X» y eso es lo que se compara contra lo
 * ganado de ese mes. Prorratear por días daría un número más fino y menos
 * entendible, y nadie podría comprobarlo a mano.
 *
 * Devuelve también si hay filas en OTRA moneda: sumarlas sería mentir, y
 * callarlo sería peor.
 */
export async function invertidoEnPeriodo(
  organizationId: string,
  desde: string,
  hasta: string,
  moneda: string
): Promise<{ cents: number; filas: number; enOtraMoneda: number }> {
  // Dos periodos se cruzan si cada uno empieza antes de que el otro termine.
  // Una fila sin fin (`end_day` NULL) sigue corriendo y cruza con todo lo que
  // venga después de su comienzo.
  const rows = await getDb()
    .select({
      amountCents: schema.adSpend.amountCents,
      currency: schema.adSpend.currency,
    })
    .from(schema.adSpend)
    .where(
      scoped(
        schema.adSpend.organizationId,
        organizationId,
        lte(schema.adSpend.startDay, hasta),
        or(isNull(schema.adSpend.endDay), gte(schema.adSpend.endDay, desde))
      )
    );

  let cents = 0;
  let filas = 0;
  let enOtraMoneda = 0;
  for (const r of rows) {
    // Sumar monedas distintas sería mentir; callarlo, peor. Se cuentan aparte
    // y el tablero avisa en vez de mostrar un total que no significa nada.
    if (r.currency !== moneda) {
      enOtraMoneda += 1;
      continue;
    }
    cents += r.amountCents;
    filas += 1;
  }
  return { cents, filas, enOtraMoneda };
}

/** Quién tiene que cargarla. NULL = nadie designado. */
export async function responsableDeInversion(
  organizationId: string
): Promise<{ id: string; name: string; email: string; phone: string | null } | null> {
  const rows = await getDb()
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
      phone: schema.organization.adSpendOwnerPhone,
    })
    .from(schema.organization)
    .innerJoin(schema.user, eq(schema.user.id, schema.organization.adSpendOwnerId))
    .where(eq(schema.organization.id, organizationId))
    .limit(1);
  return rows[0] ?? null;
}

export async function fijarResponsable(
  organizationId: string,
  userId: string | null,
  phone: string | null
): Promise<void> {
  // Sin responsable no hay teléfono que guardar: dejarlo apuntando a nadie
  // haría que el barrido le escribiera a un número huérfano.
  const limpio = userId ? (phone?.replace(/\D/g, "") || null) : null;
  await getDb()
    .update(schema.organization)
    .set({ adSpendOwnerId: userId, adSpendOwnerPhone: limpio })
    .where(eq(schema.organization.id, organizationId));
}

/** Los miembros del negocio, para elegir responsable. */
export async function miembrosParaElegir(
  organizationId: string
): Promise<{ id: string; name: string; email: string }[]> {
  return getDb()
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
    })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
    .where(eq(schema.member.organizationId, organizationId))
    .orderBy(asc(schema.user.email));
}
