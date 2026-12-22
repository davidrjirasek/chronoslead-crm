/**
 * 142 — Avisar al equipo lo que pasa con una cita.
 *
 * El 117 avisaba cuando una conversación necesitaba a una persona. Faltaba lo
 * de al lado, y se vio el 10-nov-2026 con una clienta real: el agente agendó
 * bien, la clienta pidió moverla, el agente contestó «le aviso ahora mismo a
 * nuestro equipo»… y nadie se enteró de nada. Ni de la cita original, porque
 * agendar nunca avisó, ni del cambio.
 *
 * Mismo patrón que el 117 y por las mismas razones: el destinatario es un
 * contacto más del CRM —así el aviso queda en la bandeja y se puede MIRAR
 * después—, y **jamás lanza**: que un aviso falle no puede tumbar la
 * conversación del cliente ni deshacer la cita, que ya está hecha.
 *
 * La parte de arriba son decisiones puras, probables sin levantar nada.
 */

/** Las tres plantillas, aprobadas en Meta. Sin ellas no hay aviso. */
export const PLANTILLAS_DE_CITA = {
  agendada: "cita_agendada_equipo",
  reprogramada: "cita_reprogramada_equipo",
  cancelada: "cita_cancelada_equipo",
} as const;

/**
 * 145 — La misma plantilla, con el enlace de la reunión adentro.
 *
 * El 17-nov-2026 el dueño preguntó si quien atiende recibía el enlace además
 * del día y la hora. No lo recibía: cuando se escribieron las plantillas
 * ninguna instancia tenía conector, así que no había enlace que poner. Con
 * Zoom conectado, Nathalia sabía CUÁNDO era la reunión pero no DÓNDE.
 *
 * Son plantillas aparte y no una edición de las otras por dos razones. Editar
 * una aprobada la manda de vuelta a revisión de Meta —con límite de una vez
 * cada 24 h— y durante ese rato el aviso queda en el aire. Y sobre todo:
 * **una instancia sin conector no tiene enlace que poner**, y Meta rechaza
 * una plantilla con una variable vacía. Con las dos versiones, cada
 * organización usa la que puede.
 */
export const PLANTILLAS_CON_ENLACE = {
  agendada: "cita_agendada_equipo_con_enlace",
} as const;

/**
 * 171 — La plantilla con los datos de la entrevista, en secciones.
 *
 * **Lo que Meta prohíbe es el salto de línea DENTRO de un valor**, no en el
 * cuerpo de la plantilla. El cuerpo lo escribimos nosotros al crearla, así
 * que puede tener títulos, negritas y emojis; los huecos llevan solo los
 * valores. Esa distinción es la que deja que el aviso se parezca al correo
 * que el cliente tenía antes en Go High Level en vez de ser un renglón.
 *
 * Se usa SOLO donde el negocio declaró qué datos espera y la plantilla está
 * aprobada en su cuenta. En cualquier otro caso sale la de siempre: un aviso
 * pobre es mucho mejor que ningún aviso.
 *
 * El cuerpo que hay que crear en Meta, con seis variables:
 *
 *     📅 *NUEVA ENTREVISTA AGENDADA*
 *
 *     👤 *DATOS DEL ENCARGADO*
 *     {{1}}
 *     📞 {{2}}
 *
 *     🎒 *DATOS DEL ALUMNO*
 *     {{3}}
 *
 *     🕐 *DATOS DE LA ENTREVISTA*
 *     {{4}}
 *
 *     Avisado a {{5}} · {{6}}
 */
export const PLANTILLA_CON_DATOS = "cita_agendada_equipo_datos" as const;

export type EventoDeCita = keyof typeof PLANTILLAS_DE_CITA;

/**
 * Si corresponde avisar. Tres puertas, y todas pueden cerrarse sin que sea un
 * error: una organización sin destinatario simplemente no manda avisos.
 */
export function hayQueAvisarDeCita(opts: {
  telefonoDestino: string | null | undefined;
  /** El Laboratorio jamás toca la API real, y un aviso es la API real. */
  esDePrueba: boolean;
}): boolean {
  if (!opts.telefonoDestino?.trim()) return false;
  if (opts.esDePrueba) return false;
  return true;
}

/**
 * El teléfono del cliente va en TODOS los avisos al equipo, por decisión del
 * dueño (10-nov-2026): «por si algo falle, no puede entrar a la plataforma o
 * algo así, o le pueda llamar directo». Sin teléfono —un contacto de
 * Instagram no tiene— va una frase honesta en vez de un hueco vacío.
 */
export function telefonoDelAviso(telefono: string | null | undefined): string {
  const t = telefono?.trim();
  return t || "no registrado";
}

export function nombreDelContacto(nombre: string | null | undefined): string {
  return nombre?.trim() || "un contacto";
}

/** 146 — Cada persona que tiene que enterarse de esta cita. */
export type DestinatarioDeAviso = { phone: string; name: string | null };

/**
 * 146 — PURA: quién recibe el aviso de una cita.
 *
 * El destinatario de la ORGANIZACIÓN va siempre y va primero — en Cerritos es
 * Samantha, que recibe todas las entrevistas sean del grado que sean. Los del
 * recurso se suman: la directora que va a dar esa entrevista y, cuando
 * corresponde, la psicóloga.
 *
 * Sin recurso la lista tiene un solo nombre, que es exactamente el
 * comportamiento anterior a esta spec y el de los clientes que no usan
 * recursos.
 *
 * El deduplicado es por teléfono NORMALIZADO, no por el texto: el mismo
 * número escrito «0981 123 456» en un lado y «+595981123456» en el otro es
 * una persona, y recibir el mismo aviso dos veces enseña a ignorarlos.
 */
export function destinatariosDelAviso(opts: {
  org: { alertPhone: string | null; alertName: string | null };
  delRecurso: DestinatarioDeAviso[];
  /** Cómo se compara un teléfono con otro. */
  normalizar: (telefono: string) => string;
}): DestinatarioDeAviso[] {
  const out: DestinatarioDeAviso[] = [];
  const vistos = new Set<string>();

  const sumar = (phone: string | null, name: string | null) => {
    const bruto = phone?.trim();
    if (!bruto) return;
    const clave = opts.normalizar(bruto);
    if (!clave || vistos.has(clave)) return;
    vistos.add(clave);
    out.push({ phone: bruto, name: name?.trim() || null });
  };

  sumar(opts.org.alertPhone, opts.org.alertName);
  for (const d of opts.delRecurso) sumar(d.phone, d.name);
  return out;
}

/**
 * Las variables de cada plantilla, en el orden exacto en que Meta las espera.
 * Cambiar este orden manda el aviso con los datos cruzados, y Meta no avisa.
 */
export function variablesDeCita(opts: {
  evento: EventoDeCita;
  nombreDestino: string | null | undefined;
  nombreDelContacto: string | null | undefined;
  telefonoDelContacto: string | null | undefined;
  /** Etiqueta del horario: «jue 12 nov, 10:00». */
  cuando: string;
  /** Solo en `reprogramada`: dónde estaba antes. */
  cuandoAntes?: string;
  /** 145 — El enlace de la reunión, cuando la plantilla lo lleva. */
  enlace?: string | null;
  /**
   * 171 — Los datos de ESTA entrevista, ya en el orden de los campos que el
   * negocio espera. Presentes solo cuando sale la plantilla con secciones.
   */
  datos?: string[];
}): string[] {
  const destino = opts.nombreDestino?.trim() || "equipo";
  const quien = nombreDelContacto(opts.nombreDelContacto);
  const tel = telefonoDelAviso(opts.telefonoDelContacto);

  /**
   * 171 — La plantilla con secciones: destinatario, encargado, teléfono, los
   * campos del negocio en orden, y cuándo. El orden es contrato con lo que se
   * creó en Meta; moverlo manda el curso donde va el plan y nadie avisa.
   */
  if (opts.datos) {
    return [destino, quien, tel, ...opts.datos, opts.cuando];
  }

  // 145 — «… para el {{3}}. Enlace de la reunión: {{4}}. Su teléfono es
  //  {{5}} …». El enlace va ANTES del teléfono: es lo que la persona
  //  necesita primero para entrar a la reunión.
  if (opts.evento === "agendada" && opts.enlace?.trim()) {
    return [destino, quien, opts.cuando, opts.enlace.trim(), tel];
  }

  if (opts.evento === "reprogramada") {
    // «Hola {{1}}: se reprogramó la cita con {{2}}. Era el {{3}} y pasó al
    //  {{4}}. Su teléfono es {{5}}, por si necesitás comunicarte.»
    return [destino, quien, opts.cuandoAntes ?? "—", opts.cuando, tel];
  }
  // agendada:  «… para el {{3}}. Su teléfono es {{4}} …»
  // cancelada: «… que era el {{3}}. Su teléfono es {{4}} …»
  return [destino, quien, opts.cuando, tel];
}

// ─────────────────────────────────────────────────────────────────────────────
// El envío. Compone piezas que ya existen y JAMÁS lanza.
// ─────────────────────────────────────────────────────────────────────────────

import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { scoped } from "@/lib/db/tenant";
import { normalizeMx } from "@/lib/meta/client";
import { camposEsperados, limpiarValor } from "@/lib/bookings/resumen-de-ficha";
import { getOrCreateContactByIdentity } from "@/server/inbox/identity";
import { getOrCreateConversation } from "@/server/inbox/ingest";
import { sendTemplate } from "@/server/whatsapp/templates";
import { recursoPorId } from "@/server/agenda/recursos";

/**
 * 145 — Busca una plantilla aprobada por nombre. Null si no está, para que
 * quien llama pueda probar la siguiente en vez de quedarse sin aviso.
 */
async function plantillaAprobada(
  organizationId: string,
  nombre: string
): Promise<{ id: string; name: string } | null> {
  const db = getDb();
  const filas = await db
    .select({ id: schema.template.id, name: schema.template.name })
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
  return filas[0] ?? null;
}

/**
 * 171 — Qué datos espera este negocio y cuáles tiene esta persona.
 *
 * Devuelve un valor por campo esperado, EN ORDEN, porque ese orden es
 * contrato con la plantilla que se creó en Meta. Un negocio que no declaró
 * campos devuelve vacío y el aviso sale como siempre.
 */
async function datosDelNegocio(
  organizationId: string,
  ficha: unknown
): Promise<{ clave: string; valor: unknown }[]> {
  // En su propio try, y esto NO es decorativo: sin él, un fallo buscando los
  // datos se comía el try grande de `avisarDeCita` y nadie recibía el aviso.
  // Lo encontró `aviso-a-varios.test.ts` — un aviso pobre es mucho mejor que
  // ningún aviso, y esta consulta es un lujo, no un requisito.
  try {
    const db = getDb();
    const filas = await db
      .select({ esperada: schema.agentProfile.fichaEsperada })
      .from(schema.agentProfile)
      .where(scoped(schema.agentProfile.organizationId, organizationId))
      .limit(1);
    const esperados = camposEsperados(filas[0]?.esperada);
    if (esperados.length === 0) return [];
    const f = (ficha ?? {}) as Record<string, unknown>;
    return esperados.map((c) => ({ clave: c.clave, valor: f[c.clave] }));
  } catch (err) {
    console.warn(`[aviso-cita] no pude leer los datos del negocio: ${err}`);
    return [];
  }
}

export async function avisarDeCita(opts: {
  organizationId: string;
  /**
   * La conversación del CLIENTE, cuando la cita nació de una.
   *
   * 171 — Dejó de ser obligatoria. Una cita cargada a mano o agendada desde la
   * landing no tiene conversación, y durante dos días esas dos vías **no
   * avisaron a nadie**: el aviso vivía en el camino del agente y se daba por
   * hecho que estaba en el motor. Con `contactId` alcanza.
   */
  conversationId?: string | null;
  /** De dónde sacar nombre y teléfono cuando no hay conversación. */
  contactId?: string | null;
  /** Una cita del Laboratorio jamás avisa; sin conversación lo dice la cita. */
  isTest?: boolean;
  evento: EventoDeCita;
  cuando: string;
  cuandoAntes?: string;
  /** 145 — El enlace de la reunión, si la cita lo tiene. */
  enlace?: string | null;
  /** 146 — De qué recurso es la cita: suma a sus destinatarios. */
  resourceId?: string | null;
  /**
   * 171 — Los datos de la entrevista, ya resueltos por quien llama: el campo
   * y su valor, en el orden que espera la plantilla. Vacío o ausente y el
   * aviso sale como siempre.
   */
  datos?: { clave: string; valor: unknown }[];
  /**
   * 171 — La ficha de ESTA cita, cuando la trae quien llama. Gana sobre la
   * del contacto: un encargado con dos hijos tiene una ficha sola y dos
   * entrevistas, y cada aviso tiene que hablar de SU alumno.
   */
  ficha?: unknown;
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

    const conv = opts.conversationId
      ? (
          await db
            .select({
              isTest: schema.conversation.isTest,
              contactName: schema.contact.name,
              contactPhone: schema.contact.phone,
              // 171 — De acá salen el alumno, el curso y el plan.
              ficha: schema.contact.ficha,
            })
            .from(schema.conversation)
            .innerJoin(
              schema.contact,
              eq(schema.contact.id, schema.conversation.contactId)
            )
            .where(
              scoped(
                schema.conversation.organizationId,
                opts.organizationId,
                eq(schema.conversation.id, opts.conversationId)
              )
            )
            .limit(1)
        )[0]
      : opts.contactId
        ? (
            await db
              .select({
                contactName: schema.contact.name,
                contactPhone: schema.contact.phone,
                ficha: schema.contact.ficha,
              })
              .from(schema.contact)
              .where(
                scoped(
                  schema.contact.organizationId,
                  opts.organizationId,
                  eq(schema.contact.id, opts.contactId)
                )
              )
              .limit(1)
          )[0]
        : undefined;
    if (!conv) return;

    // Sin conversación, quien sabe si la cita es de prueba es la CITA, no el
    // contacto: lo trae quien llama.
    const esDePrueba = "isTest" in conv ? Boolean(conv.isTest) : (opts.isTest ?? false);

    // 146 — El de la organización más los del recurso, sin repetidos.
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
        esDePrueba,
      })
    ) {
      return;
    }

    // 145 — Con enlace si lo hay Y la plantilla está aprobada; si no, la de
    // siempre. Así el despliegue no tiene que esperar a que Meta revise: el
    // día que apruebe, el aviso empieza a llevar el enlace solo.
    const conEnlace =
      opts.enlace?.trim() &&
      opts.evento in PLANTILLAS_CON_ENLACE
        ? PLANTILLAS_CON_ENLACE[opts.evento as keyof typeof PLANTILLAS_CON_ENLACE]
        : null;

    /**
     * 171 — La de secciones gana cuando hay datos Y está aprobada en esta
     * cuenta. Si falta cualquiera de las dos, se cae a las de siempre: el
     * aviso nunca deja de salir por esperar una revisión de Meta.
     */
    const datosDeLaCita =
      opts.datos ??
      (opts.evento === "agendada"
        ? await datosDelNegocio(opts.organizationId, opts.ficha ?? conv.ficha)
        : []);

    const conDatos =
      opts.evento === "agendada" && datosDeLaCita.length > 0
        ? await plantillaAprobada(opts.organizationId, PLANTILLA_CON_DATOS)
        : null;

    const plantilla =
      conDatos ??
      (conEnlace
        ? (await plantillaAprobada(opts.organizationId, conEnlace)) ??
          (await plantillaAprobada(
            opts.organizationId,
            PLANTILLAS_DE_CITA[opts.evento]
          ))
        : await plantillaAprobada(
            opts.organizationId,
            PLANTILLAS_DE_CITA[opts.evento]
          ));

    if (!plantilla) {
      console.warn(
        `[aviso-cita] ${opts.organizationId}: sin plantilla aprobada para "${opts.evento}"; no se avisa`
      );
      return;
    }
    const llevaEnlace = plantilla.name === conEnlace;
    const llevaDatos = plantilla.name === PLANTILLA_CON_DATOS;
    /**
     * Un valor por campo esperado, en el MISMO orden en que se creó la
     * plantilla. Lo que la familia no dijo se nombra —«no lo indicó»— en vez
     * de mandar un hueco vacío, que además Meta rechaza.
     */
    const valoresDeLosDatos = datosDeLaCita.map(
      (d) => limpiarValor(d.valor) || "no lo indicó"
    );

    // 146 — Uno por uno, y cada uno en su propio try: que el aviso a Lea
    // falle no puede dejar sin aviso a Mariel ni a Samantha. Vale la misma
    // regla del 142 — un aviso nunca tumba nada de lo que ya pasó.
    for (const d of destinatarios) {
      try {
        // El destinatario es un contacto más del CRM: así el aviso queda en la
        // bandeja y se ve a quién se le avisó y cuándo.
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
          templateId: plantilla.id,
          variables: variablesDeCita({
            evento: opts.evento,
            nombreDestino: d.name,
            nombreDelContacto: conv.contactName,
            telefonoDelContacto: conv.contactPhone,
            cuando: opts.cuando,
            cuandoAntes: opts.cuandoAntes,
            enlace: llevaEnlace ? opts.enlace : null,
            datos: llevaDatos ? valoresDeLosDatos : undefined,
          }),
        });
      } catch (err) {
        console.error(
          `[aviso-cita] ${opts.organizationId}: falló el aviso a un destinatario: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }
  } catch (err) {
    console.error(
      `[aviso-cita] no se pudo avisar de ${opts.conversationId}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

/**
 * 142 — Traduce un turno de agenda en el aviso que le toca al equipo.
 *
 * Vive aquí y no en el pipeline para que el pipeline siga sin aprender de
 * agendas: recibe qué acción se ejecutó y el turno que devolvió el motor, y
 * decide si hay algo que avisar y con qué plantilla.
 *
 * `offer_slots` no avisa: ofrecer horarios no es un hecho, es una propuesta.
 */
export async function avisoDelTurnoDeAgenda(opts: {
  organizationId: string;
  conversationId: string;
  accion: "offer_slots" | "book_slot" | "reschedule_slot" | "cancel_slot";
  turn: {
    ok: boolean;
    label?: string;
    enlace?: string | null;
    /** 146 — De qué agenda era la cita. */
    resourceId?: string | null;
  };
  /** El horario que tenía la cita antes de moverla. */
  anterior: string | null;
}): Promise<void> {
  if (!opts.turn.ok) return;
  if (opts.accion === "offer_slots") return;

  const evento: EventoDeCita =
    opts.accion === "book_slot"
      ? "agendada"
      : opts.accion === "reschedule_slot"
        ? "reprogramada"
        : "cancelada";

  // Sin etiqueta no hay aviso que valga: «se agendó una cita» sin decir cuándo
  // obliga al equipo a entrar a buscarla, que es justo lo que el aviso evita.
  const cuando = opts.turn.label?.trim();
  if (!cuando) {
    console.warn(
      `[aviso-cita] ${opts.organizationId}: turno sin etiqueta en ${opts.accion}; no se avisa`
    );
    return;
  }

  await avisarDeCita({
    organizationId: opts.organizationId,
    conversationId: opts.conversationId,
    evento,
    cuando,
    cuandoAntes: opts.anterior ?? undefined,
    enlace: opts.turn.enlace ?? null,
    resourceId: opts.turn.resourceId ?? null,
  });
}
