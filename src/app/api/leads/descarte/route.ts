import { z } from "zod";
import { apiError, parseBody, withAuth } from "@/lib/api";
import {
  candidatosADescartar,
  descartar,
  DIAS_PARA_DESCARTAR,
  etapaDeDescarte,
} from "@/server/leads/descarte";

export const dynamic = "force-dynamic";

/**
 * 175 — Los tratos que nunca arrancaron, y la acción de descartarlos.
 *
 * El GET solo mira. El POST pide la lista EXPLÍCITA de ids: no existe un
 * «descartá todo lo que te parezca». Son cientos de tratos y el que confirma
 * tiene que haber visto lo mismo que se va a mover — si entre que miró y
 * apretó entró un lead nuevo que cumple el criterio, no se lo lleva puesto.
 */
export const GET = withAuth(async (session) => {
  const [candidatos, destino] = await Promise.all([
    candidatosADescartar(session.organizationId),
    etapaDeDescarte(session.organizationId),
  ]);
  return Response.json({
    candidatos,
    total: candidatos.length,
    dias: DIAS_PARA_DESCARTAR,
    destino,
  });
});

const bodySchema = z.object({
  /** Tope por tanda: un error no puede arrasar el tablero de una sentada. */
  leadIds: z.array(z.string().min(1)).min(1).max(1000),
});

export const POST = withAuth(async (session, req: Request) => {
  const body = await parseBody(req, bodySchema);
  if (!body.ok) return body.response;

  const destino = await etapaDeDescarte(session.organizationId);
  if (!destino) {
    return apiError(
      422,
      "sin_etapa_perdida",
      "Este tablero no tiene una etapa de perdidos a donde mover los tratos"
    );
  }

  // Solo se mueve lo que HOY sigue cumpliendo el criterio. Entre que se
  // dibujó la lista y se apretó el botón alguien pudo contestar, y a ese no
  // se lo descarta.
  const vigentes = new Set(
    (await candidatosADescartar(session.organizationId)).map((c) => c.leadId)
  );
  const aMover = body.data.leadIds.filter((id) => vigentes.has(id));
  const descartadosPorCambio = body.data.leadIds.length - aMover.length;

  const r = await descartar(session.organizationId, aMover, session.userId);
  return Response.json({ ...r, yaNoCumplian: descartadosPorCambio });
});
