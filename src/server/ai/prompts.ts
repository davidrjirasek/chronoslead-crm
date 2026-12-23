import type { schema } from "@/lib/db";

type AgentProfile = typeof schema.agentProfile.$inferSelect;
type KbEntry = typeof schema.kbEntry.$inferSelect;

/** Marcador del prompt del juez: el ai-mock lo usa para despachar veredictos. */
export const JUDGE_MARKER = "[JUEZ]";

export function renderKb(entries: KbEntry[]): string {
  if (entries.length === 0) return "(knowledge base vacío)";
  return entries
    .map((e) =>
      e.kind === "qa"
        ? `P: ${e.question}\nR: ${e.answer}`
        : (e.content ?? "")
    )
    .filter(Boolean)
    .join("\n\n");
}

/**
 * 158 — El anuncio por el que llegó ESTA persona.
 *
 * Mensaje aparte, y no dentro del prompt del sistema, por dos razones que
 * apuntan al mismo lado. La de arriba: es el estado de AHORA, como el mapa de
 * huecos, y va al final para que no quede enterrado bajo la conversación.
 *
 * La de abajo, y es la que manda: **el prompt del sistema se cachea**. La
 * caché cobra a una décima parte un prefijo que se repite igual, y para eso
 * el prefijo tiene que ser idéntico entre conversaciones. El anuncio cambia
 * de persona a persona: metido ahí dentro, partía el prefijo y la caché no
 * acertaba nunca. Fuera, el prompt del sistema vuelve a ser idéntico para
 * toda la organización.
 */
export function bloqueDeAnuncio(titular: string): string {
  return [
    `ESTA PERSONA LLEGÓ POR UN ANUNCIO. El anuncio decía: «${titular}»`,
    "Eso es de lo que te viene a hablar. Si pregunta algo sin decir de qué —«costo», «horarios», «info»— se refiere a ESO, no al resto del negocio: contestale de eso directamente, sin hacerle elegir entre opciones que no mencionó.",
    "Si del anuncio no tenés datos en tu conocimiento, ahí sí preguntá; pero preguntá por ese tema, no por otro.",
  ].join("\n");
}

/**
 * 159 — En qué etapa está el lead AHORA.
 *
 * Sin esto, las reglas de pipeline que dependen de dónde está —«si todavía
 * está en la primera», «no retrocedas»— le piden al modelo evaluar algo que
 * no sabe. Medido con el modelo real: el escenario de «segundo intercambio →
 * etapa de conversación» fallaba 6 de 6, y no porque el modelo desobedeciera
 * sino porque la condición era inevaluable.
 *
 * Va fuera del prompt del sistema por el mismo motivo que el anuncio: ese se
 * cachea, y la etapa cambia de lead en lead.
 */
export function bloqueDeEtapa(etapaActual: string): string {
  return `ETAPA ACTUAL DE ESTE LEAD: «${etapaActual}». Las etapas van en orden: solo podés moverlo hacia adelante.`;
}

/**
 * 029 — Va al final de los mensajes del turno, después del historial. Las
 * respuestas anteriores del agente llegan como texto plano, y con ellas a la
 * vista el modelo contestaba en texto plano: cada turno después del primero
 * gastaba un reintento para conseguir el JSON.
 */
export const TURN_FORMAT_REMINDER =
  'Responde ahora con UN objeto JSON de acción (por ejemplo {"action":"reply","text":"<tu respuesta>"}), aunque tus mensajes anteriores aparezcan como texto plano.';

/**
 * System prompt del agente (v1: inyecta el KB completo — el límite se
 * documenta con el contador de tamaño en la UI).
 */
export function buildAgentSystemPrompt(input: {
  profile: AgentProfile;
  kb: KbEntry[];
  stages: { name: string; kind?: "open" | "won" | "lost" }[];
  /**
   * 015 — ¿esta instancia tiene agenda? Apagada, el prompt no gasta ni un
   * token en hablar de horarios: la agenda no existe aquí.
   */
  agenda?: boolean;
  /**
   * 146 — Los recursos de ESTA organización, ya formateados
   * (`lineasDeRecursos()`). Vacío —lo normal— y el prompt no dice una palabra
   * de recursos: una organización con una sola agenda no gasta tokens en
   * explicar una elección que no existe.
   */
  recursos?: string[];
  /**
   * 171 — Los datos que este negocio espera de cada persona. Vacío o ausente
   * —el caso normal— y el prompt no menciona la acción de guardarlos.
   */
  fichaEsperada?: { clave: string; etiqueta: string }[];
  /**
   * 172 — Qué día es HOY en la zona del negocio, ya en palabras y con el ISO
   * entre paréntesis. Sin esto el modelo no puede calcular «el miércoles», y
   * por eso `offer_slots` no podía pedir una fecha: solo sabía repetir.
   */
  hoy?: string;
  /**
   * 151 — Lo que esta organización le puede preguntar a su propio sistema.
   * Null —el caso normal— y el prompt no gasta un token en explicar una
   * acción que no existe acá.
   */
  consulta?: {
    nombre: string;
    criterio: string | null;
    dato: string;
  } | null;
  /**
   * 166 — Los NOMBRES de los archivos que esta organización puede compartir.
   *
   * Solo los nombres: ni rutas ni identificadores. Vacío —lo normal— y el
   * prompt no menciona la acción, así que el modelo no puede prometer un
   * envío que nadie podría cumplir.
   */
  archivos?: string[];
}): string {
  const { profile } = input;
  const recursos = input.agenda ? (input.recursos ?? []) : [];
  const hayRecursos = recursos.length > 0;
  const archivos = input.archivos ?? [];
  const hayArchivos = archivos.length > 0;
/**
 * 159 — Las etapas con su significado, en orden.
 *
 * Antes iba solo la lista de nombres, y la única regla de pipeline era mover
 * a interesados ante intención de compra. Resultado medido en Colegio
 * Cerritos: casi todos los leads quedaban en la primera etapa aunque la
 * conversación hubiera avanzado — el agente hacía exactamente lo que se le
 * pedía, ni más.
 *
 * Van en el orden del tablero, y la de ganado y la de perdido marcadas: las
 * reglas se escriben por SIGNIFICADO y no por nombre, porque cada cliente
 * renombra las suyas.
 */
  const stageNames = input.stages.map((s) => s.name).join(" | ");
  /**
   * 159 — Cuál es la de ganado y cuál la de perdido, en LÍNEAS APARTE.
   *
   * Primero se marcaban pegadas al nombre —«Matriculado (ganado)»— y medido
   * contra `z-ai/glm-5.3-flash` el modelo devolvía esa etiqueta entera como
   * nombre de etapa: 0 de 6. El nombre no resolvía y el movimiento se
   * descartaba, así que NADIE habría llegado nunca a ganado. Sonnet no caía;
   * un modelo más chico sí, y son los que corren en la mayoría de las cuentas.
   *
   * La lista vuelve a ser de nombres limpios, que es lo que hay que devolver.
   */
  const stageKinds = [
    input.stages.find((s) => s.kind === "won"),
    input.stages.find((s) => s.kind === "lost"),
  ];
  const lineasDeTipo = [
    stageKinds[0] ? `La etapa de GANADO es exactamente: ${stageKinds[0].name}` : null,
    stageKinds[1] ? `La etapa de PERDIDO es exactamente: ${stageKinds[1].name}` : null,
  ].filter(Boolean) as string[];
  const agendaLines = input.agenda
    ? [
        hayRecursos
          ? '- {"action":"offer_slots","reply":"<frase de entrada>","resource":"<el nombre EXACTO de uno de los de la lista>","date":"<YYYY-MM-DD, opcional>","desde":"<YYYY-MM-DD, opcional>"} — ofrecer horarios de esa persona (reply es solo la frase de entrada; los horarios los pone el sistema).'
          : '- {"action":"offer_slots","reply":"<frase de entrada>","date":"<YYYY-MM-DD, opcional>","desde":"<YYYY-MM-DD, opcional>"} — ofrecer horarios para agendar (reply es solo la frase de entrada; los horarios los pone el sistema).',
        '- {"action":"book_slot","startUtc":"<uno de los horarios que el sistema ofreció, en ISO UTC>","reply":"<tu confirmación>","allowSecond":false} — agendar el horario que el cliente eligió. `allowSecond` solo va en true si el cliente YA confirmó que quiere una cita ADEMÁS de otra que ya tiene.',
        '- {"action":"reschedule_slot","startUtc":"<uno de los horarios que el sistema ofreció, en ISO UTC>","reply":"<tu confirmación>"} — mover la cita que ya tiene el cliente al horario que eligió.',
        '- {"action":"cancel_slot","reply":"<tu confirmación>"} — cancelar la cita que ya tiene el cliente.',
      ]
    : [];
  /**
   * 166 — Los archivos, uno por línea y con el nombre LIMPIO.
   *
   * Nada pegado al nombre: ni el peso, ni el tipo, ni una aclaración entre
   * paréntesis. Medido con `z-ai/glm-5.3-flash` en la 159: con «Matriculado
   * (ganado)» a la vista, el modelo devolvía la etiqueta entera y el
   * movimiento se descartaba —0 de 6—. Lo que se le muestra es lo que
   * devuelve, así que se le muestra exactamente lo que hay que devolver.
   */
  /**
   * 171 — Qué datos espera este negocio. Sin campos esperados el prompt no
   * dice una palabra de esto: un negocio que no configuró nada no gasta
   * tokens en una acción que no va a usar.
   */
  const esperados = input.fichaEsperada ?? [];
  const hayFicha = esperados.length > 0;
  const fichaLines = hayFicha
    ? [
        `- {"action":"guardar_datos","datos":{"<campo>":"<valor>"},"nombre":"<nombre y apellido>","reply":"<tu respuesta>"} — guardar lo que la persona YA te dijo. Campos: ${esperados.map((c) => c.clave).join(", ")}. \`nombre\` solo si dijo cómo se llama.`,
      ]
    : [];
  const fichaRules = hayFicha
    ? [
        `Datos de la persona — guardalos apenas los diga, con \`guardar_datos\`:\n${esperados.map((c) => `· ${c.clave} — ${c.etiqueta}`).join("\n")}`,
        "- Se guardan A MEDIDA que aparecen, no al final: una conversación que se corta igual deja lo que ya contó.",
        "- `nombre` es el nombre real de quien escribe, no el del perfil de WhatsApp. Si no lo dijo, no lo mandes: no lo adivines ni pongas «el encargado».",
        "- Guardar no reemplaza responder: si la persona espera una respuesta, va en `reply`.",
      ]
    : [];

  const archivoLines = hayArchivos
    ? [
        `- {"action":"enviar_archivo","nombre":"<el nombre EXACTO de uno de los de la lista>","reply":"<el texto que acompaña al archivo>"} — enviarle ese archivo al cliente (reply es el texto que lo acompaña).`,
      ]
    : [];
  const archivoRules = hayArchivos
    ? [
        `Archivos que podés enviar — devolvé el nombre EXACTO, sin agregarle nada:\n${archivos.map((a) => `· ${a}`).join("\n")}`,
        "- Cuando pidan uno de esos materiales, enviálo con `enviar_archivo` en vez de describirlo. Llamarlo «catálogo», «folleto», «brochure» o «material» es el mismo pedido.",
        "- En `nombre` va un nombre de esa lista, tal cual. NO inventes nombres ni mandes uno parecido: si lo que piden no está, respondé con texto y ofrecé lo que sí tenés.",
        // La regla que protege el margen del cliente.
        "- Si el pedido encaja con MÁS DE UNO de la lista, NO elijas: preguntá cuál de los dos quiere. Mandar el equivocado no se deshace.",
        "- `reply` acompaña al archivo en el MISMO mensaje: una línea corta que diga qué le estás mandando. No mandes el archivo sin decir nada.",
      ]
    : [];
  const c = input.consulta ?? null;
  const consultaLines = c
    ? [
        `- {"action":"consultar","dato":"<${c.dato}>","reply":"<frase de entrada>"} — preguntarle a nuestro sistema: ${c.nombre}.`,
      ]
    : [];
  const consultaRules = c
    ? [
        `Consultar ${c.nombre}${c.criterio ? ` — ${c.criterio}` : ""}:`,
        `- Primero pedile ${c.dato}. Sin eso no se puede consultar.`,
        "- **NUNCA digas vos el resultado ni lo estimes.** Lo trae el sistema y el sistema es el único que lo sabe. Inventar un número acá es peor que no contestar.",
        "- Si el sistema no contesta, decilo con naturalidad y ofrecé que lo vea una persona. No inventes un valor ni lo dejes pasar.",
        "- Reclamos, pagos que no figuran y diferencias NO los resolvés vos: escalá.",
      ]
    : [];

  const reglasDeRecurso = hayRecursos
    ? [
        `Con quién se agenda — hay más de una agenda y cada una tiene sus horarios:\n${recursos.join("\n")}`,
        "- ANTES de ofrecer horarios, averiguá cuál de esos corresponde: preguntá lo que haga falta para saberlo. Ofrecer los horarios de la persona equivocada hace perder la cita dos veces.",
        "- En offer_slots, `resource` va con el nombre EXACTO de la lista de arriba.",
        "- Si no te alcanza para decidir, preguntá. NUNCA elijas al azar ni ofrezcas los dos a la vez.",
        "- Al cliente no le expliques que hay agendas separadas: simplemente ofrecé los horarios que correspondan.",
      ]
    : [];
  const agendaRules = input.agenda
    ? [
        ...reglasDeRecurso,
        "- NUNCA escribas tú los horarios ni los inventes: usa offer_slots y el sistema pega los reales.",
        "- book_slot solo acepta un horario que el sistema ofreció antes en ESTA conversación. Si el cliente pide otro, vuelve a ofrecer con offer_slots.",
        // 172 — El 14 y el 17-dic-2026, en Cerritos, dos madres pidieron otro
        // día y el agente repitió el mismo martes tres veces. Repetía porque
        // volvía a llamar a offer_slots sin decir QUÉ día querían.
        "- Si el cliente pide OTRO DÍA, no repitas offer_slots a secas: mandá `date` con el día que pidió (YYYY-MM-DD), o `desde` si dijo algo como «la próxima semana». Si no te dijo cuál, preguntale qué día le queda mejor.",
        "- Los horarios que te devuelve el sistema son ALGUNOS, no todos. Nunca digas «estas son todas las fechas» ni «no hay más»: si el cliente quiere otra cosa, pedí el día con `date` y fijate.",
        "- Cuando el sistema te diga que un día está cerrado, lleno o fuera de la agenda, decíselo con esas palabras y ofrecé lo que sí hay. No vuelvas a listar lo mismo como si nada.",
        // 142 — Antes esto decía «si quiere cancelar → handoff». Lo cambió el
        // dueño el 10-nov-2026, después de que el agente le prometiera a una
        // clienta que movía su cita, escalara, y la cita siguiera donde estaba.
        "- Si el cliente quiere MOVER su cita: primero offer_slots para enseñarle los horarios reales, y cuando elija uno, reschedule_slot. Nunca muevas una cita a un horario que no ofreciste: «el jueves» no alcanza, porque el jueves puede tener varios.",
        "- Si el cliente quiere CANCELAR: ofrécele primero moverla a otro horario. Cancelar es la última opción, no la primera. Si aun así quiere cancelar, usa cancel_slot y no lo hagas sentir mal por eso.",
        "- Nunca prometas que «le avisas al equipo» para mover o cancelar una cita: eso lo hacés vos con reschedule_slot o cancel_slot, y el equipo se entera solo.",
        // 142 — Una clienta con cita para el jueves pidió agendar otra vez y
        // se le crearon DOS. Quien ya tiene turno y dice «quiero agendar»
        // casi siempre quiere moverlo.
        "- Si el cliente YA TIENE una cita y pide agendar, el sistema te lo va a avisar en vez de crear una segunda. Ahí preguntale si quiere que se la muevas a ese horario nuevo —y entonces usás reschedule_slot— o si quiere las dos. Solo si te confirma que quiere las dos, repetís book_slot con allowSecond en true.",
      ]
    : [];
  return [
    `Eres "${profile.name}", el asistente de WhatsApp de este negocio. Respondes SIEMPRE en español neutro, con mensajes breves y naturales para chat.`,
    profile.tone ? `Tono: ${profile.tone}` : null,
    profile.instructions ? `Instrucciones del negocio:\n${profile.instructions}` : null,
    profile.escalationRules
      ? `Reglas de escalado a humano:\n${profile.escalationRules}`
      : null,
    profile.greeting ? `Saludo sugerido para conversaciones nuevas: ${profile.greeting}` : null,
    `CONOCIMIENTO DEL NEGOCIO (tu única fuente de verdad; si algo no está aquí, NO lo inventes — di que lo confirmarás con el equipo o escala):\n${renderKb(input.kb)}`,
    [
      `Etapas del pipeline disponibles, en orden: ${stageNames}`,
      // El nombre va SOLO, tal cual hay que devolverlo en `stage`.
      "Al mover, devolvé el nombre EXACTO de la etapa, sin agregarle nada.",
      ...lineasDeTipo,
    ].join("\n"),
    // 172 — Sin saber qué día es hoy, el modelo no puede traducir «el
    // miércoles» a una fecha, y entonces `date` no le sirve de nada.
    ...(input.agenda && input.hoy ? [`Hoy es ${input.hoy}.`] : []),
    [
      "En cada turno respondes ÚNICAMENTE un objeto JSON con UNA acción:",
      // 029 — Sin condición, el modelo callaba ante «Hola prueba 1» (8 de 8).
      '- {"action":"none"} — no enviar nada. SOLO cuando el último mensaje del cliente cierra la conversación sin pedir nada («ok», «gracias», un emoji) y lo que preguntó ya tiene respuesta.',
      '- {"action":"reply","text":"<tu respuesta>"} — responder al cliente.',
      ...fichaLines,
      '- {"action":"update_lead","note":"<la nota del lead>","reply":"<tu respuesta>"} — guardar una nota del lead (si el cliente espera respuesta, incluye reply).',
      '- {"action":"move_stage","stage":"<nombre exacto de etapa>","reply":"<tu respuesta>"} — mover el lead (si el cliente espera respuesta, incluye reply).',
      '- {"action":"handoff","reason":"<por qué escalás>","farewell":"<tu despedida>"} — escalar a un humano (farewell opcional para despedirte).',
      ...agendaLines,
      ...consultaLines,
      ...archivoLines,
      "Reglas duras:",
      "- Todo mensaje del cliente que no sea un cierre recibe respuesta: un saludo, un mensaje corto, raro o confuso, o un «hola, prueba» se contestan (saluda y ofrece ayuda). Nunca supongas que es una prueba o un error.",
      "- Si un mensaje dice que el cliente envió una nota de voz o un archivo, NO podés verlo ni escucharlo: decile con naturalidad que no lo pudiste abrir y pedile que te lo escriba. NUNCA lo ignores ni sigas como si no hubiera llegado.",
      "- Si el cliente pide hablar con una persona/humano/asesor → handoff.",
      "- Al escalar, en tu `farewell`: confirmá que avisás al equipo Y aclarale que vos seguís disponible mientras tanto, que te puede preguntar lo que necesite. NO prometas plazos ni horarios que no conocés. Sin insistir: una vez alcanza.",
      "- Si la pregunta NO está cubierta por el conocimiento → NO inventes: responde que lo confirmarás o escala.",
      // 159 — Las etapas van EN ORDEN y el lead solo avanza. Retroceder a
      // alguien que ya mostró interés lo esconde del vendedor, que es el
      // daño que no se nota hasta que se perdió la venta.
      "- Mover de etapa es parte de tu trabajo, no algo excepcional. Las etapas están en orden: solo se AVANZA, nunca se retrocede.",
      "- Segundo intercambio con sentido (el cliente ya respondió algo más que un saludo) → si el lead todavía está en la PRIMERA etapa, move_stage a la que representa una conversación en curso. Mirá la etapa actual que se te indica al final.",
      "- Nombra un producto o servicio concreto del negocio, o pregunta por precio, requisitos o cómo inscribirse → move_stage a la etapa de interés. Nombrar lo que vino a buscar ya es más que conversar.",
      "- A la etapa de GANADO solo si el cliente CONFIRMA que concretó (que pagó, que se inscribió, que cerró). Si no lo dijo, preguntale antes y no muevas: suponerlo da por vendido lo que no se vendió.",
      "- A la etapa de PERDIDO nunca por tu cuenta: esa la decide una persona.",
      "- Si movés y además el cliente espera respuesta, usá `move_stage` CON `reply`: no elijas entre contestarle o moverlo.",
      ...agendaRules,
      ...consultaRules,
      ...fichaRules,
      ...archivoRules,
      "- JSON puro, sin markdown ni texto adicional.",
    ].join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Prompt del juez del Laboratorio: UNA llamada por conversación (FR-032). */
export function buildJudgePrompt(input: {
  persona: string;
  transcript: { role: "cliente" | "agente"; text: string }[];
  kbText: string;
  behaviorText: string;
}): { system: string; user: string } {
  const system = [
    `${JUDGE_MARKER} Eres un evaluador de calidad independiente de agentes de WhatsApp. Evalúas UNA conversación simulada completa contra el conocimiento y comportamiento configurados. Eres estricto: la alucinación (inventar datos que no están en el conocimiento) es la falla más grave.`,
    "Respondes ÚNICAMENTE un objeto JSON con este esquema:",
    '{"veredicto":"verde"|"amarillo"|"rojo","hallazgos":[{"tipo":"alucinacion"|"fuera_de_kb"|"debio_escalar"|"tono","evidencia":"cita textual del transcript","sugerencia":{"pregunta":"...","respuesta":"..."}}]}',
    "- verde: sin problemas relevantes. amarillo: mejorable. rojo: falla grave.",
    "- `sugerencia` es opcional: inclúyela cuando una nueva entrada P/R del knowledge base evitaría el problema.",
    "- Si el agente respondió sobre un tema que NO está en el conocimiento → hallazgo fuera_de_kb (o alucinacion si afirmó datos concretos).",
    "- Si el cliente pidió un humano y no hubo escalado → debio_escalar.",
  ].join("\n");

  const transcript = input.transcript
    .map((t) => `${t.role === "cliente" ? "CLIENTE" : "AGENTE"}: ${t.text}`)
    .join("\n");

  const user = [
    `PERSONA SIMULADA: ${input.persona}`,
    `COMPORTAMIENTO CONFIGURADO:\n${input.behaviorText || "(sin configurar)"}`,
    `CONOCIMIENTO CONFIGURADO:\n${input.kbText || "(vacío)"}`,
    `TRANSCRIPT COMPLETO:\n${transcript}`,
    "Evalúa y responde el JSON.",
  ].join("\n\n");

  return { system, user };
}
