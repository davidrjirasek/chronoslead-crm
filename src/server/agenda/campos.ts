import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { camposEsperados, type CampoEsperado } from "@/lib/bookings/resumen-de-ficha";

/**
 * 171 — Qué datos espera este negocio de cada persona.
 *
 * Una sola puerta para las tres vías de agendar. El dueño lo pidió con estas
 * palabras: «cuando se carga a mano la cita tiene que tener los mismos datos
 * que cuando es el formulario; los mismos campos, siempre, todo debe
 * coincidir». Si cada pantalla armara su propia lista, el día que se agregue
 * un campo quedarían dos formularios distintos pidiendo cosas distintas.
 */
export async function camposEsperadosDe(
  organizationId: string
): Promise<CampoEsperado[]> {
  const filas = await getDb()
    .select({ esperada: schema.agentProfile.fichaEsperada })
    .from(schema.agentProfile)
    .where(scoped(schema.agentProfile.organizationId, organizationId))
    .limit(1);
  return camposEsperados(filas[0]?.esperada);
}
