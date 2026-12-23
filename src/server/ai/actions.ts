import { z } from "zod";

/**
 * Acción tipada del agente: exactamente UNA por turno (FR-021).
 * El servidor valida cada acción contra sus allowlists (etapas de la org);
 * lo que no valida se degrada, nunca se ejecuta a ciegas.
 */
const baseActions = [
  z.object({ action: z.literal("none") }),
  z.object({ action: z.literal("reply"), text: z.string().min(1) }),
  z.object({
    action: z.literal("update_lead"),
    note: z.string().min(1),
    reply: z.string().optional(),
  }),
  z.object({
    action: z.literal("move_stage"),
    stage: z.string().min(1),
    reply: z.string().optional(),
  }),
  /**
   * 171 — Guardar lo que la persona ya dijo.
   *
   * El agente de Cerritos pedía nombre del encargado, nombre del alumno,
   * curso y plan —y la familia los daba— pero todo quedaba como texto suelto
   * en la conversación: quien recibía la entrevista tenía que leer el chat
   * entero para saber de qué grado era. La ficha del contacto existía desde
   * hacía meses y el agente no la escribía.
   *
   * `nombre` va aparte de los datos porque no es un campo cualquiera: pisa el
   * nombre del contacto, que hasta hoy era el del perfil de WhatsApp («Yoli»).
   * Solo se manda cuando la persona dijo cómo se llama.
   */
  z.object({
    action: z.literal("guardar_datos"),
    datos: z.record(z.string().min(1), z.string()).optional(),
    nombre: z.string().min(1).optional(),
    reply: z.string().optional(),
  }),
  z.object({
    action: z.literal("handoff"),
    reason: z.string().optional(),
    farewell: z.string().optional(),
  }),
] as const;

/**
 * 015 — Las dos acciones de agenda. Solo se registran si esta instancia tiene
 * la bandera encendida: donde no hay agenda, el modelo ni siquiera puede
 * nombrarlas.
 *
 * `reply` es una introducción opcional, NO la lista de horarios: los horarios
 * los pega el motor con las etiquetas reales. Y `startUtc` tiene que ser
 * exactamente uno de los que el sistema ofreció — si no, el motor lo rechaza y
 * se re-ofrece.
 */
const agendaActions = [
  z.object({
    action: z.literal("offer_slots"),
    reply: z.string().optional(),
    /**
     * 146 — De quién son los horarios que se ofrecen, por NOMBRE. Solo existe
     * donde la organización tiene agenda por recurso; en las demás el modelo
     * ni siquiera sabe que el campo está.
     *
     * Un nombre que no resuelve degrada — nunca se adivina entre dos
     * recursos: con dos directores, elegir mal manda a la familia con la
     * persona equivocada.
     */
    resource: z.string().optional(),
    /**
     * 172 — Un día concreto, en YYYY-MM-DD. Es lo que faltaba: sin esto, a
     * «¿puede ser otro día?» el motor recalculaba lo mismo y el agente
     * repetía el mismo martes tres veces (Cerritos, 14 y 17-dic-2026).
     *
     * El motor contesta ese día con la verdad —cerrado, lleno, pasado, fuera
     * de horizonte— y ofrece alternativas. Una fecha mal escrita se ignora y
     * se cae al reparto de siempre.
     */
    date: z.string().optional(),
    /** 172 — A partir de qué día buscar, en YYYY-MM-DD: «la próxima semana». */
    desde: z.string().optional(),
  }),
  z.object({
    action: z.literal("book_slot"),
    startUtc: z.string().min(1),
    reply: z.string().optional(),
    /**
     * 142 — Agendar una SEGUNDA cita a alguien que ya tiene una.
     *
     * Por defecto el motor se niega: el 10-nov-2026 el agente le agendó a una
     * clienta un turno nuevo sin enterarse de que ya tenía uno, y el equipo
     * terminó con dos citas de la misma persona en la agenda. Lo normal es que
     * «quiero agendar» de alguien con cita abierta signifique moverla.
     *
     * Solo se pone en true cuando el cliente confirmó que quiere las DOS. Sin
     * esta puerta, el agente quedaría trabado ante el caso legítimo.
     */
    allowSecond: z.boolean().optional(),
    /**
     * 146 — Se acepta por compatibilidad con lo que el modelo escriba, pero
     * NO decide nada: el recurso de la reserva sale de la oferta registrada,
     * que es donde el instante y la persona se prometieron juntos.
     */
    resource: z.string().optional(),
  }),
  /**
   * 142 — Mover y cancelar. Hasta la 142 el agente solo sabía CREAR citas: si
   * el cliente pedía otro día, lo único que podía hacer era prometer que
   * avisaba al equipo y escalar. Eso dejaba la cita donde estaba y, si el
   * aviso no salía, la promesa no llegaba a nadie.
   *
   * `startUtc` tiene la misma regla que al reservar: solo vale un instante que
   * el sistema ofreció en ESTA conversación. El modelo no inventa horarios ni
   * para mover.
   */
  z.object({
    action: z.literal("reschedule_slot"),
    startUtc: z.string().min(1),
    reply: z.string().optional(),
  }),
  z.object({
    action: z.literal("cancel_slot"),
    reply: z.string().optional(),
  }),
] as const;

/**
 * 151 — Preguntarle al sistema del negocio.
 *
 * Solo se registra donde la organización configuró una consulta. El modelo
 * manda el dato que capturó —una cédula, un número de pedido— y nada más: el
 * valor viene del servicio. La regla la hereda del diseño que ya funcionaba
 * en Go High Level y es la que importa: **el modelo captura, nunca calcula**.
 * Un saldo inventado es peor que no contestar.
 */
const consultaActions = [
  z.object({
    action: z.literal("consultar"),
    dato: z.string().min(1),
    reply: z.string().optional(),
  }),
] as const;

/**
 * 166 — Enviar un archivo que el negocio cargó en Ajustes.
 *
 * Solo se registra donde la organización tiene archivos. Donde no hay, el
 * modelo ni siquiera sabe que la acción existe, y por eso no puede prometer
 * un envío que nadie podría cumplir.
 *
 * `nombre` es el nombre EXACTO de uno de los archivos que se le listaron. No
 * se resuelve por parecido: lo verifica `resolverArchivo`, y sin coincidencia
 * la acción degrada a respuesta de texto. Un cliente puede tener un catálogo
 * sin precios y otro con precios y margen: mandar el equivocado una vez no se
 * recupera.
 */
const archivoActions = [
  z.object({
    action: z.literal("enviar_archivo"),
    nombre: z.string().min(1),
    reply: z.string().optional(),
  }),
] as const;

export const AgentAction = z.discriminatedUnion("action", [
  ...baseActions,
  ...agendaActions,
  ...consultaActions,
  ...archivoActions,
]);

/**
 * El esquema que se le exige al modelo en ESTE turno.
 *
 * Las cuatro combinaciones se escriben enteras a propósito: armarlas con
 * `spread` condicional le quita a TypeScript el discriminante y el turno
 * pierde el tipado justo donde más importa —qué acción vino y con qué campos.
 */
export function agentActionSchema(
  agenda: boolean,
  consulta = false,
  archivos = false
) {
  // 166 — Con tres banderas son ocho ramas, y se escriben enteras por el mismo
  // motivo que antes eran cuatro: el spread condicional borra el
  // discriminante. La repetición es el precio de que el turno siga tipado.
  if (archivos) {
    if (agenda && consulta) {
      return z.discriminatedUnion("action", [
        ...baseActions,
        ...agendaActions,
        ...consultaActions,
        ...archivoActions,
      ]);
    }
    if (agenda) {
      return z.discriminatedUnion("action", [
        ...baseActions,
        ...agendaActions,
        ...archivoActions,
      ]);
    }
    if (consulta) {
      return z.discriminatedUnion("action", [
        ...baseActions,
        ...consultaActions,
        ...archivoActions,
      ]);
    }
    return z.discriminatedUnion("action", [...baseActions, ...archivoActions]);
  }
  if (agenda && consulta) {
    return z.discriminatedUnion("action", [
      ...baseActions,
      ...agendaActions,
      ...consultaActions,
    ]);
  }
  if (agenda) {
    return z.discriminatedUnion("action", [...baseActions, ...agendaActions]);
  }
  if (consulta) {
    return z.discriminatedUnion("action", [...baseActions, ...consultaActions]);
  }
  return z.discriminatedUnion("action", [...baseActions]);
}

export type AgentActionType = z.infer<typeof AgentAction>;

/**
 * Resuelve el nombre de etapa devuelto por el modelo contra las etapas reales
 * de la organización (exacto → lower-case). Sin match: degradar a reply/none.
 */
export function resolveStage(
  requested: string,
  stages: { id: string; name: string }[]
): { id: string; name: string } | null {
  const exact = stages.find((s) => s.name === requested.trim());
  if (exact) return exact;
  const lower = requested.trim().toLowerCase();
  const porMinusculas = stages.find((s) => s.name.toLowerCase() === lower);
  if (porMinusculas) return porMinusculas;

  /**
   * 159 — Un paréntesis de más no puede costar una venta.
   *
   * Medido contra `z-ai/glm-5.3-flash`: devolvía «Matriculado (ganado)»,
   * copiando la aclaración del tipo que el prompt mostraba junto al nombre.
   * No resolvía, el movimiento se descartaba y NADIE llegaba a ganado — 0 de
   * 6. El prompt ya se corrigió para no dar pie a eso, pero la puerta se deja
   * tolerante: cualquier modelo puede agregar una coletilla, y descartar un
   * cierre por un paréntesis es el peor cambio posible por el detalle más
   * chico.
   *
   * Se recorta SOLO un paréntesis final. Una etapa que de verdad se llame
   * «Cerrado (final)» sigue resolviendo antes, por los dos intentos de arriba.
   */
  const sinParentesis = lower.replace(/\s*\([^()]*\)\s*$/, "").trim();
  if (!sinParentesis || sinParentesis === lower) return null;
  return stages.find((s) => s.name.toLowerCase() === sinParentesis) ?? null;
}

/** Degrada una acción que no se pudo ejecutar (FR-021 / contrato ai.md). */
/**
 * 173 — ¿Esto le dice algo a quien lo recibe?
 *
 * El 23-dic-2026, en Blulory, un cliente preguntó «Precio» y el agente le
 * contestó «...». No fue un error del modelo a secas: el prompt usaba
 * literalmente `"..."` como marcador del texto a escribir, y un modelo chico
 * copia el marcador. Lo grave no era eso, sino que nada lo miraba: lo que
 * viniera en `text` salía a WhatsApp.
 *
 * Los signos sueltos no son una respuesta. Un emoji SÍ lo es —«👍» contesta—,
 * así que solo se descarta lo que después de quitar espacios y puntuación no
 * deja nada.
 */
const SOLO_SIGNOS = /[\s.,;:!¡?¿\-–—_·…"'`()[\]{}<>*/\\|+=~^]/gu;

export function esRespuestaUtil(text: string | null | undefined): boolean {
  if (typeof text !== "string") return false;
  return text.replace(SOLO_SIGNOS, "").length > 0;
}

export function degradeAction(action: AgentActionType): AgentActionType {
  if (
    action.action === "move_stage" ||
    action.action === "offer_slots" ||
    action.action === "book_slot" ||
    action.action === "reschedule_slot" ||
    action.action === "cancel_slot" ||
    action.action === "consultar" ||
    // 166 — Un archivo que no resuelve degrada a texto. Es la mitad del
    // candado: la otra mitad es no elegir «el más parecido».
    action.action === "enviar_archivo"
  ) {
    return action.reply
      ? { action: "reply", text: action.reply }
      : { action: "none" };
  }
  return action;
}
