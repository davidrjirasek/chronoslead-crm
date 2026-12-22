/**
 * 142 — Los dos recordatorios del día de la cita.
 *
 * Son dos destinatarios distintos y por eso dos funciones: al EQUIPO se le
 * avisa en su propia conversación del CRM —la misma donde ya le llegan los
 * avisos de atención humana—, y al CLIENTE se le escribe en la suya.
 *
 * Los dos van por plantilla, y no es una preferencia: un recordatorio sale
 * una hora antes de la cita, y la conversación donde se agendó pudo haber
 * sido hace días. Fuera de la ventana de 24 h de WhatsApp, lo único que entra
 * es una plantilla aprobada.
 *
 * Como el 117 y el aviso de cita: componen piezas que ya existen y JAMÁS
 * lanzan. Que un recordatorio falle no puede tumbar nada — la cita sigue en
 * pie y el barrido ya marcó que lo intentó.
 */

import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { scoped } from "@/lib/db/tenant";
import { normalizeMx } from "@/lib/meta/client";
import { getOrCreateContactByIdentity } from "@/server/inbox/identity";
import { getOrCreateConversation } from "@/server/inbox/ingest";
import { sendTemplate } from "@/server/whatsapp/templates";
import {
  destinatariosDelAviso,
  hayQueAvisarDeCita,
  nombreDelContacto,
  telefonoDelAviso,
} from "@/server/ai/aviso-de-cita";
import { recursoPorId } from "@/server/agenda/recursos";

export const PLANTILLA_RECORDATORIO_EQUIPO = "cita_recordatorio_equipo";
export const PLANTILLA_RECORDATORIO_CLIENTE = "cita_recordatorio_cliente";

/**
 * 145 — Las mismas, con el enlace de la reunión adentro.
 *
 * El recordatorio sale una hora antes: es JUSTO el momento en que hace falta
 * el enlace. Sin él, la persona tiene que ir a buscar el mensaje de cuando
 * agendó, que puede ser de hace días. Vale para los dos lados — quien atiende
 * y quien viene.
 *
 * Se eligen solo si la cita tiene enlace y la plantilla está aprobada; si no,
 * sale la de siempre. Ver `PLANTILLAS_CON_ENLACE` en `aviso-de-cita.ts`.
 */
export const PLANTILLA_RECORDATORIO_EQUIPO_CON_ENLACE =
  "cita_recordatorio_equipo_con_enlace";
export const PLANTILLA_RECORDATORIO_CLIENTE_CON_ENLACE =
  "cita_recordatorio_cliente_con_enlace";

/** Busca una plantilla aprobada; null si no está (y lo deja dicho en el log). */
async function plantillaAprobada(
  organizationId: string,
  nombre: string
): Promise<{ id: string; conEnlace: boolean } | null> {
  const db = getDb();
  const filas = await db
    .select({ id: schema.template.id })
    .from(schema.template)
    .where(
      scoped(
        schema.template.organizationId,
        organizationId,
        and(
          eq(schema.template.name, nombre),
          eq(schema.template.status, "approved")
        )!
      )
    )
    .limit(1);
  const fila = filas[0];
  if (!fila) {
    // Sin aviso en el log cuando es la variante con enlace: que no esté
    // aprobada todavía es normal, y quien llama ya prueba la de siempre.
    if (!nombre.endsWith("_con_enlace")) {
      console.warn(
        `[recordatorio] ${organizationId}: sin plantilla "${nombre}" aprobada; no se recuerda`
      );
    }
    return null;
  }
  return { id: fila.id, conEnlace: nombre.endsWith("_con_enlace") };
}

/** Contexto del cliente: nombre, teléfono y si la conversación es de prueba. */
/**
 * 171 — De dónde salen el nombre y el teléfono del cliente.
 *
 * Antes solo de la conversación, y por eso las citas cargadas a mano o
 * agendadas desde la landing —que no tienen conversación— se quedaban sin
 * recordatorio: ni el equipo ni la familia. Con el contacto alcanza, y el
 * contacto está siempre.
 */
async function contextoDelCliente(
  organizationId: string,
  conversationId: string | null,
  contactId: string | null
): Promise<{
  isTest: boolean;
  contactName: string | null;
  contactPhone: string | null;
} | null> {
  if (conversationId) {
    return contextoDeLaConversacion(organizationId, conversationId);
  }
  if (!contactId) return null;
  const filas = await getDb()
    .select({
      contactName: schema.contact.name,
      contactPhone: schema.contact.phone,
    })
    .from(schema.contact)
    .where(
      scoped(
        schema.contact.organizationId,
        organizationId,
        eq(schema.contact.id, contactId)
      )
    )
    .limit(1);
  const c = filas[0];
  // Sin conversación no puede ser del Laboratorio: el barrido descarta las
  // citas de prueba mucho antes de llegar hasta acá.
  return c
    ? { isTest: false, contactName: c.contactName, contactPhone: c.contactPhone }
    : null;
}

async function contextoDeLaConversacion(
  organizationId: string,
  conversationId: string
) {
  const db = getDb();
  const filas = await db
    .select({
      isTest: schema.conversation.isTest,
      contactName: schema.contact.name,
      contactPhone: schema.contact.phone,
    })
    .from(schema.conversation)
    .innerJoin(
      schema.contact,
      eq(schema.contact.id, schema.conversation.contactId)
    )
    .where(
      scoped(
        schema.conversation.organizationId,
        organizationId,
        eq(schema.conversation.id, conversationId)
      )
    )
    .limit(1);
  return filas[0] ?? null;
}

/**
 * «Hola {{1}}: hoy tenés una cita con {{2}} a las {{3}}. Su teléfono es
 *  {{4}}, por si necesitás comunicarte.»
 */
export async function recordarAlEquipo(opts: {
  organizationId: string;
  /** La conversación del CLIENTE, cuando la cita nació de una. */
  conversationId?: string | null;
  /** 171 — De dónde sacar nombre y teléfono cuando no hay conversación. */
  contactId?: string | null;
  hora: string;
  /** La etiqueta completa, solo para el log cuando algo sale mal. */
  etiqueta?: string;
  /** 145 — El enlace de la reunión, si la cita lo tiene. */
  enlace?: string | null;
  /** 146 — De qué recurso es la cita: suma a sus destinatarios. */
  resourceId?: string | null;
}): Promise<void> {
  try {
    const db = getDb();
    const orgs = await db
      .select({
        alertPhone: schema.organization.alertPhone,
        alertName: schema.organization.alertName,
      })
      .from(schema.organization)
      .where(eq(schema.organization.id, opts.organizationId))
      .limit(1);
    const org = orgs[0];

    const conv = await contextoDelCliente(
      opts.organizationId,
      opts.conversationId ?? null,
      opts.contactId ?? null
    );
    if (!conv) return;

    // 146 — Los mismos destinatarios que el aviso de la cita: el de la
    // organización más los del recurso. Un recordatorio que llega a menos
    // gente que el aviso es peor que no tenerlo: quien esperaba el suyo
    // aprende a no confiar en ninguno.
    const recurso = opts.resourceId
      ? await recursoPorId(opts.organizationId, opts.resourceId)
      : null;
    const destinatarios = destinatariosDelAviso({
      org: {
        alertPhone: org?.alertPhone ?? null,
        alertName: org?.alertName ?? null,
      },
      delRecurso: recurso?.avisos ?? [],
      normalizar: (t) => normalizeMx(t.replace(/\D/g, "")),
    });

    if (
      !hayQueAvisarDeCita({
        telefonoDestino: destinatarios[0]?.phone,
        esDePrueba: conv.isTest,
      })
    ) {
      return;
    }

    const enlace = opts.enlace?.trim() || null;
    const plantillaId = enlace
      ? (await plantillaAprobada(
          opts.organizationId,
          PLANTILLA_RECORDATORIO_EQUIPO_CON_ENLACE
        )) ??
        (await plantillaAprobada(
          opts.organizationId,
          PLANTILLA_RECORDATORIO_EQUIPO
        ))
      : await plantillaAprobada(
          opts.organizationId,
          PLANTILLA_RECORDATORIO_EQUIPO
        );
    if (!plantillaId) return;
    const equipoConEnlace = plantillaId.conEnlace;

    // Cada uno en su propio try: que falle el de una persona no puede dejar
    // sin recordatorio a las demás.
    for (const d of destinatarios) {
      try {
        const telefono = normalizeMx(d.phone.replace(/\D/g, ""));
        const destino = await getOrCreateContactByIdentity(
          opts.organizationId,
          {
            identity: telefono,
            phone: telefono,
            waUserId: null,
            profileName: d.name,
            channel: "whatsapp",
          }
        );
        const conversacionDelAviso = await getOrCreateConversation(
          opts.organizationId,
          destino.contact.id
        );

        await sendTemplate({
          organizationId: opts.organizationId,
          conversationId: conversacionDelAviso.id,
          templateId: plantillaId.id,
          variables: equipoConEnlace
            ? [
                d.name?.trim() || "equipo",
                nombreDelContacto(conv.contactName),
                opts.hora,
                enlace!,
                telefonoDelAviso(conv.contactPhone),
              ]
            : [
                d.name?.trim() || "equipo",
                nombreDelContacto(conv.contactName),
                opts.hora,
                telefonoDelAviso(conv.contactPhone),
              ],
        });
      } catch (err) {
        console.error(
          `[recordatorio] ${opts.organizationId}: falló el de un destinatario: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }
  } catch (err) {
    console.error(
      `[recordatorio] el equipo no recibió el de ${opts.conversationId}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

/**
 * «Hola {{1}}, te recordamos tu cita de hoy a las {{2}} con {{3}}. Si
 *  necesitás moverla, respondé este mensaje y lo vemos.»
 *
 * El {{3}} es el nombre del negocio, que sale de la marca de la organización:
 * por eso la misma plantilla sirve para los nueve clientes.
 */
export async function recordarAlCliente(opts: {
  organizationId: string;
  /** La conversación, cuando la cita nació de una. */
  conversationId?: string | null;
  /**
   * 171 — Sin conversación igual hay que avisarle: la familia que agendó
   * desde la landing leyó en pantalla «vas a recibir un recordatorio una hora
   * antes», y durante dos días esa promesa no se cumplió.
   */
  contactId?: string | null;
  hora: string;
  /** 145 — El enlace de la reunión, si la cita lo tiene. */
  enlace?: string | null;
}): Promise<void> {
  try {
    const db = getDb();
    const conv = await contextoDelCliente(
      opts.organizationId,
      opts.conversationId ?? null,
      opts.contactId ?? null
    );
    if (!conv) return;
    // El Laboratorio jamás toca la API real.
    if (conv.isTest) return;

    const orgs = await db
      .select({ name: schema.organization.name })
      .from(schema.organization)
      .where(eq(schema.organization.id, opts.organizationId))
      .limit(1);

    const nombre = nombreDePila(conv.contactName);
    if (!nombre) {
      console.warn(
        `[recordatorio] ${opts.conversationId}: el contacto no tiene nombre; no se le recuerda`
      );
      return;
    }

    const enlace = opts.enlace?.trim() || null;
    const plantillaId = enlace
      ? (await plantillaAprobada(
          opts.organizationId,
          PLANTILLA_RECORDATORIO_CLIENTE_CON_ENLACE
        )) ??
        (await plantillaAprobada(
          opts.organizationId,
          PLANTILLA_RECORDATORIO_CLIENTE
        ))
      : await plantillaAprobada(
          opts.organizationId,
          PLANTILLA_RECORDATORIO_CLIENTE
        );
    if (!plantillaId) return;

    const negocio = orgs[0]?.name?.trim() || "nosotros";
    // Sin conversación previa —cita de la landing o cargada a mano— se usa la
    // del propio contacto: el recordatorio tiene que salir igual.
    const conversacion =
      opts.conversationId ??
      (opts.contactId
        ? (await getOrCreateConversation(opts.organizationId, opts.contactId)).id
        : null);
    if (!conversacion) return;
    await sendTemplate({
      organizationId: opts.organizationId,
      conversationId: conversacion,
      templateId: plantillaId.id,
      variables: plantillaId.conEnlace
        ? [nombre, opts.hora, negocio, enlace!]
        : [nombre, opts.hora, negocio],
    });
  } catch (err) {
    console.error(
      `[recordatorio] el cliente no recibió el de ${opts.conversationId}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

/**
 * Solo el primer nombre. «Hola Lucía Jazmín Franco, te recordamos…» suena a
 * carta de banco; «Hola Lucía» suena a la persona que la atendió.
 *
 * Devuelve null cuando no hay nombre, y entonces el recordatorio al cliente
 * NO sale: la plantilla empieza por «Hola {{1}},» y cualquier relleno la
 * arruina («Hola hola», «Hola un contacto»). El del equipo sí sale igual,
 * porque ahí el nombre del cliente va en medio de la frase y «un contacto» se
 * lee bien.
 */
export function nombreDePila(nombre: string | null | undefined): string | null {
  const limpio = nombre?.trim();
  if (!limpio) return null;
  return limpio.split(/\s+/)[0] ?? limpio;
}
