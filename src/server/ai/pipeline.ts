import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { scoped } from "@/lib/db/tenant";
import { moveLeadToStage as moveLeadThroughHistory } from "@/server/leads/stage-history";
import { getEnv } from "@/lib/env";
import { chatJson, type ChatMessage } from "@/lib/ai";
import { isAiConfiguredFor } from "@/lib/ai/provider";
import { publish } from "@/server/events/bus";
import { isWindowOpen } from "@/server/inbox/window";
import { windowMsFor } from "@/server/channels/capabilities";
import { SendError, sendMediaMessage, sendText } from "@/server/inbox/send";
import {
  assetDeArchivo,
  listarArchivos,
} from "@/server/archivos/catalogo";
import { resolverArchivo } from "@/server/archivos/resolver";
import { readMediaFile } from "@/server/whatsapp/media";
import {
  agentActionSchema,
  degradeAction,
  esRespuestaUtil,
  resolveStage,
  type AgentActionType,
} from "@/server/ai/actions";
import { HANDOFF_BACKUP_ACK, matchesHandoffIntent } from "@/server/ai/handoff";
import {
  bloqueDeAnuncio,
  bloqueDeEtapa,
  buildAgentSystemPrompt,
  TURN_FORMAT_REMINDER,
} from "@/server/ai/prompts";
import {
  atendidoPorPersona,
  debidosVigentes,
  ordenarParaElTurno,
  quedanDebidos,
} from "@/server/ai/orden-turno";
import { getAttributionForConversation } from "@/server/attribution/store";
import { agendaEnabled } from "@/server/agenda/flag";
import { getSettings } from "@/server/agenda/settings";
import { dayLabelOfDateInTz, todayInTz } from "@/lib/time/slots";
import {
  lineasDeRecursos,
  recursosActivos,
} from "@/server/agenda/recursos";
import { consultaDisponible, preguntarAlSistema } from "@/server/consulta";
import {
  bookSlot,
  cancelSlot,
  offerSlots,
  rescheduleSlot,
} from "@/server/agenda/agent";
import { proximaCitaDeLaConversacion } from "@/server/agenda/service";
import { avisoDelTurnoDeAgenda } from "@/server/ai/aviso-de-cita";
import { upsertFicha } from "@/server/bot/ficha";
import { camposEsperados } from "@/lib/bookings/resumen-de-ficha";
import { contenidoParaElModelo } from "@/server/ai/contenido";
import { avisarAtencionHumana } from "@/server/ai/aviso-de-atencion";
import { respuestaRescatable } from "@/server/ai/rescate";
import { agenteSilenciado } from "@/server/ai/silencio";
import { getOffers, mapaDeHuecosParaModelo } from "@/server/agenda/offers";

/**
 * Turno del agente (FR-021..FR-025).
 *
 * Coalesce + lock in-process por conversación: ráfagas de mensajes → UNA
 * respuesta; nunca dos turnos simultáneos; lo que llega durante un turno
 * re-encola exactamente un turno más. Suficiente para el monolito de una
 * instancia (sin colas externas — Constitución II).
 *
 * 025 — La entrada lleva además qué entrantes DEBE el siguiente turno. Lo que
 * el cliente escribe mientras el modelo piensa queda, por hora, antes de la
 * respuesta que sale de ese turno; sin esa cuenta el turno siguiente lee una
 * conversación que termina en su propia respuesta. Es la misma memoria que el
 * despacho guarda en `dispatch.message_ids`, aquí en proceso, como `pending`.
 */

type CoalesceEntry = {
  timer: ReturnType<typeof setTimeout> | null;
  running: boolean;
  pending: boolean;
  /** Entrantes anotados para el siguiente turno. */
  debidos: Set<string>;
};

const globalForAgent = globalThis as unknown as {
  __agentCoalesce?: Map<string, CoalesceEntry>;
};

function coalesceMap(): Map<string, CoalesceEntry> {
  if (!globalForAgent.__agentCoalesce) {
    globalForAgent.__agentCoalesce = new Map();
  }
  return globalForAgent.__agentCoalesce;
}

/**
 * Punto de entrada con debounce (mensajes entrantes reales). `messageId` es
 * el entrante que lo provoca.
 */
export function scheduleAgentTurn(
  conversationId: string,
  messageId: string
): void {
  const map = coalesceMap();
  const entry = map.get(conversationId) ?? {
    timer: null,
    running: false,
    pending: false,
    debidos: new Set<string>(),
  };
  map.set(conversationId, entry);
  entry.debidos.add(messageId);

  if (entry.running) {
    entry.pending = true; // se re-encola al terminar el turno actual
    return;
  }
  if (entry.timer) clearTimeout(entry.timer);
  const delay = getEnv().AGENT_COALESCE_MS;
  entry.timer = setTimeout(() => {
    entry.timer = null;
    void executeTurn(conversationId);
  }, delay);
}

async function executeTurn(conversationId: string): Promise<void> {
  const map = coalesceMap();
  const entry = map.get(conversationId);
  if (!entry || entry.running) return;
  entry.running = true;
  // Lo anotado hasta aquí es de ESTE turno. Lo que entre desde ahora cae en
  // un conjunto nuevo: es lo que, al terminar, puede seguir debiéndose.
  const deEsteTurno = [...entry.debidos];
  entry.debidos = new Set();
  let leido: TurnoLeido | undefined;
  try {
    leido = await runAgentTurn(conversationId, { debidos: deEsteTurno });
  } catch (err) {
    console.error("[agente] turno falló:", err);
  } finally {
    entry.running = false;
    // Si el turno no llegó a leer (falló, o se calló antes de abrir el
    // historial), lo que traía se sigue debiendo.
    if (!leido) for (const id of deEsteTurno) entry.debidos.add(id);
    // Y si leyó, lo que entró mientras tanto y alcanzó a ver ya está
    // atendido: repetir el turno sería contestarle dos veces.
    const quedan = quedanDebidos(entry.debidos, leido?.vistos);
    entry.debidos = new Set(quedan);
    const repetir = entry.pending && quedan.length > 0;
    entry.pending = false;
    if (repetir) {
      void executeTurn(conversationId);
    } else {
      map.delete(conversationId);
    }
  }
}

/** Lo que el turno alcanzó a leer. Ausente si no llegó a abrir el historial. */
export type TurnoLeido = { vistos: string[] };

/**
 * Ejecuta UN turno del agente ahora (el Laboratorio lo llama directo, con
 * debounce 0 y sin pasar por el coalesce).
 *
 * 025 — `debidos` son los entrantes que este turno tiene que atender; solo los
 * pasa el coalesce. Devuelve qué entrantes leyó: quien lo llamó lo compara con
 * lo que entró mientras el modelo pensaba, que el turno no pudo ver.
 */
export async function runAgentTurn(
  conversationId: string,
  opciones: { debidos?: readonly string[] } = {}
): Promise<TurnoLeido | undefined> {
  const db = getDb();
  const convRows = await db
    .select()
    .from(schema.conversation)
    .where(eq(schema.conversation.id, conversationId))
    .limit(1);
  const conversation = convRows[0];
  if (!conversation) return;
  const organizationId = conversation.organizationId;

  // ¿Esta organización tiene IA? Lo guardado en Ajustes → IA, o si no, el
  // entorno. Sin proveedor, o con la llave pausada por el proveedor, el
  // mensaje se queda en la bandeja para que lo atienda una persona — y el
  // dueño ve el motivo en el banner y en Ajustes → IA. Va ANTES de cualquier
  // efecto (traspasos por ventana o por frase): sin IA no hay turno.
  if (!(await isAiConfiguredFor(organizationId))) return;

  // Condiciones de silencio: handoff activo o IA apagada en la conversación.
  if (!conversation.aiEnabled) return;
  // 112 — Marcada para atención humana no es lo mismo que atendida: mientras
  // nadie conteste, el agente sigue disponible (ver `silencio.ts`).
  if (agenteSilenciado(conversation.handoffAt, conversation.handoffReason)) return;

  const profileRows = await db
    .select()
    .from(schema.agentProfile)
    .where(eq(schema.agentProfile.organizationId, organizationId))
    .limit(1);
  const profile = profileRows[0];
  if (!profile) return;
  // El toggle global aplica a conversaciones reales; el Laboratorio evalúa el
  // comportamiento configurado aunque el agente aún no esté encendido.
  if (!conversation.isTest && !profile.enabled) return;

  const recientes = await db
    .select()
    .from(schema.message)
    .where(eq(schema.message.conversationId, conversationId))
    .orderBy(desc(schema.message.createdAt))
    .limit(20);
  recientes.reverse();
  // Por id y no solo «los últimos 20»: un mensaje debido que ya no quepa en
  // esa ventana seguiría debiéndose después de cada turno.
  const debidos = opciones.debidos?.length
    ? await db
        .select()
        .from(schema.message)
        .where(
          scoped(
            schema.message.organizationId,
            organizationId,
            and(
              eq(schema.message.conversationId, conversationId),
              eq(schema.message.direction, "in"),
              inArray(schema.message.id, [...opciones.debidos])
            )
          )
        )
    : [];
  const vigentes = debidosVigentes(recientes, debidos);
  const history = ordenarParaElTurno(recientes, vigentes);

  /**
   * 147 — Los pies de foto del historial.
   *
   * WhatsApp manda el texto que el cliente escribe junto a una imagen en
   * `image.caption`, no en `text.body`: la ingesta lo guarda bien en
   * `media_asset`, pero el historial del turno es un select sobre `message`
   * sin join, así que nunca llegaba al modelo. El dato estaba en la base, sin
   * usar, y el agente contestaba «no puedo verla» a alguien que le había
   * escrito una pregunta.
   *
   * Se resuelve con UNA consulta más, y solo cuando hay adjuntos: lo normal
   * —una conversación de puro texto— no paga nada.
   */
  const conAdjunto = history
    .map((m) => m.mediaAssetId)
    .filter((id): id is string => Boolean(id));
  const pies = new Map<string, string>();
  if (conAdjunto.length > 0) {
    const filas = await db
      .select({
        id: schema.mediaAsset.id,
        caption: schema.mediaAsset.caption,
      })
      .from(schema.mediaAsset)
      .where(
        scoped(
          schema.mediaAsset.organizationId,
          organizationId,
          inArray(schema.mediaAsset.id, conAdjunto)
        )
      );
    for (const f of filas) {
      if (f.caption?.trim()) pies.set(f.id, f.caption);
    }
  }
  const lastInbound = [...history].reverse().find((m) => m.direction === "in");
  if (!lastInbound) return;
  const leido: TurnoLeido = {
    vistos: history.filter((m) => m.direction === "in").map((m) => m.id),
  };

  // Una persona contestó desde la bandeja antes de que este turno arrancara:
  // lo que lo provocó ya está atendido. Solo en el camino del coalesce (el
  // que trae debidos); el Laboratorio no tiene quien conteste a mano.
  if (opciones.debidos && !vigentes.length && atendidoPorPersona(recientes)) {
    return leido;
  }

  // Ventana cerrada: el agente JAMÁS envía texto libre → handoff 'ventana'.
  if (
    !conversation.isTest &&
    !isWindowOpen(
      conversation.lastInboundAt,
      new Date(),
      windowMsFor(conversation.channel)
    )
  ) {
    await applyHandoff(conversationId, organizationId, "ventana");
    return leido;
  }

  // Patrón de respaldo ANTES del LLM (FR-022). Avisa y traspasa, en el mismo
  // orden que el camino del modelo (`farewell` y luego handoff): callar ante
  // quien pide una persona se lee como que el bot dejó de contestar.
  // 112 — Solo en la TRANSICIÓN. Desde que el agente puede seguir hablando
  // en una conversación ya traspasada, el acuse necesita esta guarda: un turno
  // re-encolado lee el mismo entrante y volvería a acusar. Decirle dos veces
  // «te paso con el equipo» a quien ya lo pidió es ruido, no atención.
  if (
    !conversation.handoffAt &&
    lastInbound.text &&
    matchesHandoffIntent(lastInbound.text)
  ) {
    await acknowledgeHandoff(conversation);
    await applyHandoff(conversationId, organizationId, "cliente");
    return leido;
  }

  const kb = await db
    .select()
    .from(schema.kbEntry)
    .where(eq(schema.kbEntry.organizationId, organizationId))
    .orderBy(asc(schema.kbEntry.createdAt));
  const stages = await db
    .select({
      id: schema.pipelineStage.id,
      name: schema.pipelineStage.name,
      /**
       * 159 — El TIPO, no solo el nombre.
       *
       * Las etapas son de cada cliente y se renombran: «Cliente» puede
       * llamarse «Matriculado» o «Vendido», y «Perdido» puede ser «Perdido o
       * remarketing». Mandándole al modelo solo los nombres, una regla
       * genérica tendría que adivinar cuál es la de ganado. El tipo lo dice
       * sin ambigüedad y vale para los nueve clientes.
       */
      kind: schema.pipelineStage.kind,
    })
    .from(schema.pipelineStage)
    .where(eq(schema.pipelineStage.organizationId, organizationId))
    .orderBy(asc(schema.pipelineStage.position));

  /**
   * 159 — En qué etapa está este lead, para decírselo al modelo. Sin esto, las
   * reglas que dependen de dónde está no se pueden evaluar: el escenario del
   * segundo intercambio fallaba 6 de 6 por eso, no por desobediencia.
   */
  const leadActual = await db
    .select({ stageId: schema.lead.stageId })
    .from(schema.lead)
    .where(
      scoped(
        schema.lead.organizationId,
        organizationId,
        eq(schema.lead.contactId, conversation.contactId)
      )
    )
    .limit(1);
  const etapaActual =
    stages.find((s) => s.id === leadActual[0]?.stageId)?.name ?? null;

  const agenda = agendaEnabled();

  /**
   * 015 — Los huecos vigentes, con su instante exacto.
   *
   * `book_slot` exige el `startUtc` y `findOffered` compara por epoch, sin
   * tolerancia. Pero al modelo solo le llegaban el prompt y el historial de
   * TEXTO, donde están las etiquetas que leyó el cliente —«lun 7 sep, 11:00»—
   * sin año, sin zona y sin la fecha de hoy. Con eso, acertar el instante era
   * cuestión de suerte: el rechazo caía siempre en `slot_not_offered`, cuyo
   * texto es fijo, y la conversación se quedaba en bucle repitiendo la lista.
   *
   * Es un agujero de INTEGRACIÓN: las pruebas de contrato pasan porque
   * inyectan el ISO correcto, que es justo lo que el modelo no tenía.
   *
   * Sin oferta vigente no se añade nada, así que el modelo sigue obligado a
   * ofrecer antes de reservar. Se entrega el catálogo COMPLETO, no solo los
   * tres que se enseñaron: si el cliente pide otro día, ese hueco ya estaba
   * registrado como ofrecido y ahora el modelo también lo conoce.
   *
   * Reportado por @Diony7004 en #50, con el diagnóstico ya hecho.
   */
  const ofertas = agenda ? await getOffers(organizationId, conversationId) : [];
  // 172 — Qué día es hoy, en la zona del negocio. Si la lectura falla se sigue
  // sin la línea: el agente pierde poder pedir una fecha, no el turno entero.
  const hoy = agenda
    ? await getSettings(organizationId)
        .then((cfg) => {
          const iso = todayInTz(new Date(), cfg.timezone);
          return `${dayLabelOfDateInTz(iso, cfg.timezone)} (${iso})`;
        })
        .catch(() => undefined)
    : undefined;
  const mapaDeHuecos = mapaDeHuecosParaModelo(ofertas);

  // 146 — Los recursos de esta organización, si los usa. Lista vacía —el caso
  // normal— y el prompt no menciona recursos en absoluto.
  const recursos = agenda
    ? lineasDeRecursos(await recursosActivos(organizationId))
    : [];

  // 151 — Lo que esta organización le puede preguntar a su propio sistema.
  // Null —el caso normal— y el modelo ni se entera de que la acción existe.
  const consulta = await consultaDisponible(organizationId);

  /**
   * 158 — El anuncio por el que llegó esta conversación.
   *
   * Se guardaba desde la 016 y solo se dibujaba en la tarjeta de la pantalla.
   * El modelo contestaba a ciegas: en Cerritos, 142 de 192 conversaciones
   * vienen de un anuncio, y a todas les faltaba la mitad de la pregunta.
   *
   * Jamás tumba el turno: si la lectura falla, se sigue sin anuncio, que es
   * exactamente como venía funcionando hasta hoy.
   */
  const anuncio = await getAttributionForConversation(organizationId, conversationId)
    .then((fila) => {
      const titular = fila?.headline?.trim();
      return titular ? { titular } : null;
    })
    .catch(() => null);

  /**
   * 166 — Los archivos que ESTA organización puede compartir.
   *
   * Vacío —lo normal hasta que alguien carga uno— y ni el prompt ni el
   * esquema mencionan la acción: el modelo no puede prometer un envío que
   * nadie podría cumplir.
   *
   * Si la lectura falla se sigue sin archivos. Perder la posibilidad de
   * mandar el catálogo es molesto; tumbar el turno y dejar al cliente sin
   * ninguna respuesta es peor.
   */
  const archivos = await listarArchivos(organizationId).catch(() => []);
  const hayArchivos = archivos.length > 0;

  const messages: ChatMessage[] = [
    {
      role: "system",
      content: buildAgentSystemPrompt({
        profile,
        kb,
        stages,
        agenda,
        hoy,
        recursos,
        fichaEsperada: camposEsperados(profile.fichaEsperada),
        consulta: consulta
          ? {
              nombre: consulta.name,
              criterio: consulta.criterio,
              dato: consulta.datoPedido,
            }
          : null,
      archivos: archivos.map((a) => a.nombre),
      }),
    },
    ...history
      .map((m) => ({
        role: m.direction === "in" ? ("user" as const) : ("assistant" as const),
        content: contenidoParaElModelo({
          ...m,
          caption: m.mediaAssetId ? (pies.get(m.mediaAssetId) ?? null) : null,
        }),
      }))
      .filter((m): m is { role: "user" | "assistant"; content: string } =>
        m.content !== null
      ),
    /**
     * Va AL FINAL, después del historial: es el estado de AHORA, y ponerlo
     * antes lo dejaría enterrado bajo la conversación en cuanto esta crezca.
     */
    /**
     * 158 — El anuncio va acá y no en el prompt del sistema: ese se cachea, y
     * la caché solo acierta si el prefijo es idéntico entre conversaciones.
     * El anuncio cambia de persona a persona.
     */
    ...(anuncio
      ? [{ role: "system" as const, content: bloqueDeAnuncio(anuncio.titular) }]
      : []),
    ...(mapaDeHuecos
      ? [{ role: "system" as const, content: mapaDeHuecos }]
      : []),
    ...(etapaActual
      ? [{ role: "system" as const, content: bloqueDeEtapa(etapaActual) }]
      : []),
    // 029 — Lo último que lee el modelo: contestar con el JSON de la acción.
    { role: "system", content: TURN_FORMAT_REMINDER },
  ];

  const result = await chatJson(
    agentActionSchema(agenda, Boolean(consulta), hayArchivos),
    messages,
    { organizationId }
  );
  if (!result.ok) {
    if (result.error === "not_configured") return leido;

    /**
     * 115 — Antes de escalar, mirar si el modelo igual contestó algo bueno.
     *
     * A veces el modelo escribe la frase suelta en vez del objeto JSON. Los
     * tres reintentos de `chatJson` vuelven igual y el turno se perdía con una
     * respuesta perfecta adentro. Si la frase se le puede decir a una persona,
     * se manda; el turno queda servido y nadie se queda esperando.
     */
    const rescate = respuestaRescatable(result.raw);
    if (rescate) {
      console.warn(
        `[agente] el modelo contestó sin JSON; se rescata la frase (${result.detail})`
      );
      await deliverReply(conversation, rescate);
      return leido;
    }

    // Fallo persistente del proveedor o salida imposible → escalar (FR-022).
    console.error(`[agente] fallo del proveedor (raw): ${result.detail}`);
    await applyHandoff(conversationId, organizationId, "error");
    return leido;
  }

  let action: AgentActionType = result.data;

  /**
   * 151 — Preguntarle al sistema del negocio.
   *
   * El modelo mandó el dato que capturó; el valor lo trae el servicio y se le
   * entrega al cliente TAL CUAL. El modelo no lo ve antes ni lo redacta: esa
   * es toda la garantía de que no puede inventar un saldo.
   *
   * Si el servicio no contesta se dice con naturalidad. Un tercero caído no
   * puede volverse un número falso.
   */
  if (action.action === "consultar") {
    if (!consulta) {
      action = degradeAction(action);
    } else {
      const r = await preguntarAlSistema(organizationId, action.dato, {
        config: consulta,
      });
      if (r.ok) {
        const intro = action.reply?.trim();
        await deliverReply(
          conversation,
          intro ? `${intro}\n${r.valor}` : r.valor
        );
      } else {
        console.warn(
          `[consulta] ${organizationId}: ${r.motivo} — ${r.detalle}`
        );
        await deliverReply(
          conversation,
          "No pude consultarlo en este momento. Lo reviso con el equipo y te confirmo."
        );
      }
      return leido;
    }
  }

  /**
   * 166 — Enviar un archivo del negocio.
   *
   * El candado está en `resolverArchivo`: sin coincidencia NO se manda nada y
   * la acción degrada a texto. No se elige «el más parecido» — un cliente
   * puede tener un catálogo sin precios y otro con margen mayorista, y
   * mandar el equivocado una vez no se recupera.
   *
   * Un fallo del envío tampoco tumba el turno: se registra y el cliente
   * recibe igual la respuesta que lo acompañaba.
   */
  if (action.action === "enviar_archivo") {
    const elegido = hayArchivos
      ? resolverArchivo(action.nombre, archivos)
      : null;
    if (!elegido) {
      if (hayArchivos) {
        console.warn(
          `[archivos] ${organizationId}: el modelo pidió «${action.nombre}», que no está en la lista — se degrada a texto`
        );
      }
      action = degradeAction(action);
    } else {
      try {
        const asset = await assetDeArchivo(organizationId, elegido.id);
        if (!asset) throw new Error("el archivo ya no tiene su asset");
        const data = await readMediaFile(organizationId, asset.assetId);
        await sendMediaMessage({
          conversationId,
          organizationId,
          file: {
            data,
            mimeType: asset.mimeType ?? "application/octet-stream",
            fileName: asset.fileName ?? elegido.nombre,
          },
          caption: action.reply?.trim() || undefined,
          aiGenerated: true,
        });
        return leido;
      } catch (err) {
        console.error(
          `[archivos] ${organizationId}: no se pudo enviar «${elegido.nombre}»:`,
          err
        );
        // El cliente no se queda sin nada: si el modelo escribió un texto para
        // acompañar el archivo, ese texto sale igual.
        action = degradeAction(action);
      }
    }
  }

  // 015 — Agenda. Un fallo del motor degrada el turno (el agente responde sin
  // agendar), nunca lo tumba: quedarse callado es peor que no agendar.
  if (
    action.action === "offer_slots" ||
    action.action === "book_slot" ||
    action.action === "reschedule_slot" ||
    action.action === "cancel_slot"
  ) {
    if (!agenda) {
      action = degradeAction(action);
    } else {
      try {
        // 142: `anterior` se lee ANTES de mover, porque después ya no existe.
        // Un aviso de reprogramación sin el horario viejo no dice nada.
        const anterior =
          action.action === "reschedule_slot"
            ? await proximaCitaDeLaConversacion(organizationId, conversationId)
            : null;

        const turn =
          action.action === "offer_slots"
            ? await offerSlots({
                organizationId,
                conversationId,
                intro: action.reply,
                resource: action.resource,
                date: action.date,
                desde: action.desde,
              })
            : action.action === "book_slot"
              ? await bookSlot({
                  organizationId,
                  conversationId,
                  startUtc: action.startUtc,
                  confirmation: action.reply,
                  allowSecond: action.allowSecond,
                })
              : action.action === "reschedule_slot"
                ? await rescheduleSlot({
                    organizationId,
                    conversationId,
                    startUtc: action.startUtc,
                    confirmation: action.reply,
                  })
                : await cancelSlot({
                    organizationId,
                    conversationId,
                    confirmation: action.reply,
                  });

        await deliverReply(conversation, turn.text);
        if (turn.ok) {
          // 142: el equipo se entera de lo que pasó con la cita. Va después
          // de contestarle al cliente y nunca lanza: la cita ya está hecha, y
          // un aviso que falla no puede deshacerla.
          await avisoDelTurnoDeAgenda({
            organizationId,
            conversationId,
            accion: action.action,
            turn,
            anterior,
          });
          publish(organizationId, {
            type: "conversation.updated",
            data: { conversation: { id: conversationId } },
          });
        }
        return leido;
      } catch (err) {
        console.error(`[agente] el motor de agenda falló: ${err}`);
        action = degradeAction(action);
      }
    }
  }

  if (action.action === "move_stage") {
    const stage = resolveStage(action.stage, stages);
    if (!stage) {
      action = degradeAction(action);
    } else {
      await moveLeadToStage(
        organizationId,
        conversation.contactId,
        stage.id,
        stages
      );
      publish(organizationId, {
        type: "conversation.updated",
        data: { conversation: { id: conversationId } },
      });
      if (action.reply) {
        await deliverReply(conversation, action.reply);
      }
      return leido;
    }
  }

  switch (action.action) {
    case "none":
      return leido;
    case "reply":
      await deliverReply(conversation, action.text);
      return leido;
    case "update_lead": {
      await appendLeadNote(organizationId, conversation.contactId, action.note);
      if (action.reply) await deliverReply(conversation, action.reply);
      return leido;
    }
    case "guardar_datos": {
      await guardarDatosDeLaPersona(organizationId, conversation.contactId, {
        datos: action.datos,
        nombre: action.nombre,
      });
      if (action.reply) await deliverReply(conversation, action.reply);
      return leido;
    }
    case "handoff": {
      if (action.farewell) {
        await deliverReply(conversation, action.farewell);
      }
      // 117 — `action.reason` se descartaba. Es lo que hace útil al aviso.
      await applyHandoff(
        conversationId,
        organizationId,
        "modelo",
        action.reason
      );
      return leido;
    }
  }
  return leido;
}

type Conversation = typeof schema.conversation.$inferSelect;

/** Entrega la respuesta: envío real o persistencia sandbox (is_test). */
async function deliverReply(
  conversation: Conversation,
  text: string
): Promise<void> {
  /**
   * 173 — Una respuesta que no dice nada no se manda.
   *
   * Pasó en Blulory: «Precio» → «...». Quien pregunta un precio y recibe tres
   * puntos no vuelve a preguntar, y nadie se entera de que hay que atenderlo.
   * Por eso no se descarta en silencio: la conversación pasa a una persona,
   * que es lo que terminó haciendo una vendedora a mano.
   */
  if (!esRespuestaUtil(text)) {
    console.warn(
      `[agente] ${conversation.id}: respuesta sin contenido, no se envía. Pasa a una persona.`
    );
    await applyHandoff(
      conversation.id,
      conversation.organizationId,
      "modelo",
      "El agente devolvió una respuesta vacía"
    );
    return;
  }
  if (conversation.isTest) {
    await persistTestOutbound(conversation, text);
    return;
  }
  try {
    await sendText({
      conversationId: conversation.id,
      organizationId: conversation.organizationId,
      text,
      aiGenerated: true,
    });
  } catch (err) {
    if (err instanceof SendError && err.code === "window_closed") {
      await applyHandoff(conversation.id, conversation.organizationId, "ventana");
      return;
    }
    // 022 — El canal ya no admite más mensajes hasta que el cliente escriba
    // (el tope de TikTok). No se traspasa: dejaría la IA en pausa para siempre
    // por algo que se arregla solo con el siguiente mensaje del cliente.
    if (err instanceof SendError && err.code === "message_limit") {
      console.warn(
        `[agente] ${conversation.id}: ${err.message}. No se envía y la IA sigue activa.`
      );
      return;
    }
    throw err;
  }
}

/**
 * FR-022 — El acuse del patrón de respaldo, antes de traspasar.
 *
 * Sale por `deliverReply`, el mismo camino que el `farewell` del modelo, así
 * que hereda sus garantías: una conversación del Laboratorio lo persiste sin
 * tocar la API, y con la ventana de 24 h cerrada no sale texto libre (el turno
 * ya traspasó por `ventana` antes de llegar aquí, y el emisor lo rechazaría
 * igual). Tampoco se repite si el turno vuelve a correr: el traspaso deja
 * `handoffAt` puesto y el turno siguiente se calla en la primera comprobación,
 * igual que tras el `farewell`.
 *
 * Lo único que cambia respecto a ese camino: si el envío falla, el traspaso
 * se aplica IGUAL. Quien pidió una persona tiene que llegar a una aunque el
 * aviso no haya salido; dejarlo con la IA encendida sería peor que el silencio.
 */
async function acknowledgeHandoff(conversation: Conversation): Promise<void> {
  try {
    await deliverReply(conversation, HANDOFF_BACKUP_ACK);
  } catch (err) {
    console.error(
      `[agente] el acuse del traspaso no salió en ${conversation.id}; se traspasa igual:`,
      err
    );
  }
}

/** Mensaje saliente del sandbox: se persiste, JAMÁS toca la API (FR-031). */
async function persistTestOutbound(
  conversation: Conversation,
  text: string
): Promise<void> {
  const db = getDb();
  await db.insert(schema.message).values({
    id: newId("message"),
    organizationId: conversation.organizationId,
    conversationId: conversation.id,
    direction: "out",
    type: "text",
    text,
    status: "sent",
    aiGenerated: true,
    origin: "ai",
  });
  await db
    .update(schema.conversation)
    .set({ lastMessageAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.conversation.id, conversation.id));
}

export async function applyHandoff(
  conversationId: string,
  organizationId: string,
  reason: "cliente" | "modelo" | "error" | "ventana",
  /** 117 — Por qué, en palabras del modelo. Va tal cual en el aviso. */
  nota?: string | null
): Promise<void> {
  const db = getDb();

  /**
   * 117 — Hay que saber si YA estaba escalada ANTES de escribir.
   *
   * Esta función escribe cada vez que se la llama, sin mirar el estado
   * previo. Sin esta lectura, un cliente que manda cinco mensajes a una
   * conversación ya escalada generaría cinco avisos. Solo el PASO a escalada
   * avisa.
   */
  const previas = await db
    .select({ handoffAt: schema.conversation.handoffAt })
    .from(schema.conversation)
    .where(eq(schema.conversation.id, conversationId))
    .limit(1);
  const yaEstabaEscalada = Boolean(previas[0]?.handoffAt);

  const updated = await db
    .update(schema.conversation)
    .set({
      handoffAt: new Date(),
      handoffReason: reason,
      ...(nota?.trim() ? { handoffNote: nota.trim() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.conversation.id, conversationId))
    .returning();
  if (!updated[0]) return;

  // El aviso nunca lanza: si falla, la conversación del cliente sigue igual.
  await avisarAtencionHumana({
    organizationId,
    conversationId,
    motivo: reason,
    nota,
    yaEstabaEscalada,
  });
  publish(organizationId, {
    type: "conversation.updated",
    data: {
      conversation: { id: conversationId, handoffReason: reason },
    },
  });
}

/**
 * 159 — ¿La etapa destino está ANTES que donde ya está el lead?
 *
 * Pura a propósito: es la única regla que protege de esconder un lead, y
 * tiene que poder probarse sin levantar nada.
 *
 * Se deja pasar cuando falta información —el lead no tiene etapa, o alguna de
 * las dos no está en la lista porque la borraron— porque ahí no hay con qué
 * comparar, y quedarse quieto es peor que avanzar.
 */
export function esRetroceso(
  desdeId: string | null,
  haciaId: string,
  stages: { id: string }[]
): boolean {
  if (!desdeId || desdeId === haciaId) return false;
  const desde = stages.findIndex((s) => s.id === desdeId);
  const hacia = stages.findIndex((s) => s.id === haciaId);
  if (desde === -1 || hacia === -1) return false;
  return hacia < desde;
}

async function moveLeadToStage(
  organizationId: string,
  contactId: string,
  stageId: string,
  /** 159 — Las etapas en el orden del tablero, para no dejarlo retroceder. */
  stages: { id: string }[]
): Promise<void> {
  const db = getDb();
  const rows = await db
    .select({ id: schema.lead.id, stageId: schema.lead.stageId })
    .from(schema.lead)
    .where(
      scoped(
        schema.lead.organizationId,
        organizationId,
        eq(schema.lead.contactId, contactId)
      )
    )
    .limit(1);
  const leadId = rows[0]?.id;
  if (!leadId) return;

  /**
   * 159 — El lead solo AVANZA.
   *
   * La regla está en el prompt, pero un prompt es un pedido: basta un turno
   * raro para que el modelo mande a «conversación» a alguien que ya estaba en
   * «interesado». Eso lo esconde del vendedor, y es un daño que no se nota
   * hasta que se perdió la venta — por eso se cierra acá y no solo allá.
   *
   * Si la etapa actual no está en la lista (la borraron mientras tanto), no
   * hay con qué comparar y se deja pasar: el movimiento del agente es mejor
   * que quedarse quieto.
   */
  if (esRetroceso(rows[0]?.stageId ?? null, stageId, stages)) {
    console.warn(
      `[agente] no se retrocede el lead ${leadId}: ya está más adelante`
    );
    return;
  }

  // Por la puerta única: el agente mueve tarjetas igual que el dueño, y su
  // movimiento tiene que quedar en la bitácora o el embudo mentirá sobre
  // quién hizo avanzar cada lead.
  await moveLeadThroughHistory({
    organizationId,
    leadId,
    toStageId: stageId,
    source: "bot",
    extra: { lastActivityAt: new Date() },
    // El agente no clasifica pérdidas: si su etapa destino resultara ser la
    // perdida, la puerta lo rechaza y el lead se queda donde está — mejor eso
    // que un motivo inventado.
  });
}

/**
 * 171 — Lo que la persona dijo, guardado donde se lo encuentra después.
 *
 * Dos cosas distintas en una acción: los datos van a la ficha del contacto
 * —la misma que escribe el formulario de la landing— y el nombre pisa el del
 * contacto, que hasta hoy era el del perfil de WhatsApp.
 *
 * **El nombre solo se pisa si viene algo de verdad.** Un modelo que devuelve
 * «el encargado» o «no lo dijo» como nombre deja la ficha peor que antes, así
 * que se descarta lo vacío y lo absurdamente largo. Nada de esto puede tumbar
 * el turno: si falla, se registra y la conversación sigue.
 */
async function guardarDatosDeLaPersona(
  organizationId: string,
  contactId: string,
  input: { datos?: Record<string, string>; nombre?: string }
): Promise<void> {
  try {
    const datos = input.datos ?? {};
    if (Object.keys(datos).length > 0) {
      await upsertFicha({ organizationId, contactId, ficha: datos });
    }
    const nombre = input.nombre?.trim();
    if (nombre && nombre.length <= 120) {
      await getDb()
        .update(schema.contact)
        .set({ name: nombre, updatedAt: new Date() })
        .where(scoped(schema.contact.organizationId, organizationId, eq(schema.contact.id, contactId)));
    }
  } catch (err) {
    console.warn(`[agenda] no pude guardar los datos de la persona: ${err}`);
  }
}

async function appendLeadNote(
  organizationId: string,
  contactId: string,
  note: string
): Promise<void> {
  const db = getDb();
  const rows = await db
    .select({ id: schema.contact.id, notes: schema.contact.notes })
    .from(schema.contact)
    .where(eq(schema.contact.id, contactId))
    .limit(1);
  const contact = rows[0];
  if (!contact) return;
  const stamped = `[IA] ${note}`;
  await db
    .update(schema.contact)
    .set({
      notes: contact.notes ? `${contact.notes}\n${stamped}` : stamped,
      updatedAt: new Date(),
    })
    .where(eq(schema.contact.id, contact.id));
}
