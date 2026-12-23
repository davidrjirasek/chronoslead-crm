import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";

/**
 * 174 — La etapa de GANADO de este negocio, con el nombre que ella le puso.
 *
 * El dueño lo pidió así: que cada cliente tenga lo suyo y no una constante en
 * el código. No hace falta configuración nueva — el Pipeline ya es
 * personalizable y cada organización ya nombra su etapa ganada. Lo que faltaba
 * era usar ese nombre fuera del tablero.
 *
 * `null` si el negocio no tiene etapa ganada: ahí no se ofrece marcar la
 * venta, en vez de inventar una etapa.
 */
export async function etapaGanadaDe(
  organizationId: string
): Promise<{ id: string; name: string } | null> {
  const rows = await getDb()
    .select({ id: schema.pipelineStage.id, name: schema.pipelineStage.name })
    .from(schema.pipelineStage)
    .where(
      scoped(
        schema.pipelineStage.organizationId,
        organizationId,
        eq(schema.pipelineStage.kind, "won")
      )
    )
    .limit(1);
  return rows[0] ?? null;
}
