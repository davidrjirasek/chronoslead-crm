import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Tiempo: todas las columnas son `timestamp without time zone` y el marco es
 * UTC. Drizzle lo respeta en ambas direcciones; `now()` de los `defaultNow()`
 * solo lo respeta porque la conexión fija `TimeZone: "UTC"`
 * (ver src/lib/db/index.ts). No cambies una columna a `timestamptz` de forma
 * aislada: al leerla Drizzle seguiría añadiéndole "+0000" salvo que también
 * lleve `{ withTimezone: true }`.
 */

/* ============================================================
 * Auth (Better Auth + plugin organization)
 * ============================================================ */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  activeOrganizationId: text("active_organization_id"),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").unique(),
  logo: text("logo"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  metadata: text("metadata"),
  // 102: permite rotar la URL del webhook de UNA organización sin tocar las
  // demás. Subirlo invalida la URL anterior de esa organización.
  webhookTokenVersion: integer("webhook_token_version").notNull().default(1),
  /**
   * 104: hasta cuándo está pagada. NULL = activa (cliente nuevo o cortesía):
   * nadie se queda fuera por un campo vacío. De esta fecha se derivan la gracia
   * y la suspensión por impago; no se guarda ningún estado calculado.
   */
  paidThrough: timestamp("paid_through"),
  /**
   * 104: suspensión MANUAL, por un motivo que no es el dinero. Gana sobre la
   * fecha de pago y pagar no la levanta: la quita el operador.
   */
  suspendedAt: timestamp("suspended_at"),
  suspendedReason: text("suspended_reason"),
  /**
   * 117: a quién avisar cuando una conversación necesita a una persona.
   * NULL APAGA la función: un cliente recién dado de alta no manda avisos y
   * no falla por eso. `alert_name` es el {{1}} de la plantilla.
   */
  alertPhone: text("alert_phone"),
  alertName: text("alert_name"),
  /**
   * 174 — Quién tiene que cargar la inversión en pauta de este cliente.
   *
   * Es lo ÚNICO que permite recordarle a alguien que NO cargó: sin fila
   * cargada no hay de dónde deducir el nombre. Va aparte de «quién cargó cada
   * fila», que sale de la sesión y es histórico.
   *
   * NULL = nadie designado, y entonces no se recuerda a nadie: molestar al
   * dueño por algo que quizá no le toca enseña a ignorar los avisos.
   */
  adSpendOwnerId: text("ad_spend_owner_id"),
  /**
   * 174 — A qué WhatsApp se le avisa. El usuario designado dice QUIÉN es
   * responsable; esto dice por dónde alcanzarlo, porque `user` no guarda
   * teléfono. Sin número no se manda nada: un responsable sin teléfono es un
   * nombre, no un destinatario.
   */
  adSpendOwnerPhone: text("ad_spend_owner_phone"),
  /**
   * 146: si ESTA organización usa agenda por recurso. Apagado —el default— se
   * comporta exactamente como antes de la 146: una agenda, un destinatario de
   * aviso, ni una pantalla nueva.
   *
   * Es una columna y no una bandera de despliegue a propósito. `AGENDA` es una
   * variable de entorno, y una sola instancia sirve a todos los clientes: lo
   * que prende por entorno prende para todos. El opt-in real aquí es por
   * cliente, lo da el operador desde el panel, y por eso vive en la base.
   * Tampoco se agrega una segunda bandera de entorno encima: ADR-002 ya
   * descartó esa ceremonia cuando la configuración sola alcanza.
   */
  agendaResources: boolean("agenda_resources").notNull().default(false),
  /**
   * 161 — Presupuesto mensual de IA de este cliente, en dólares.
   *
   * **Vacío significa sin presupuesto, y eso NO es un error:** no se le
   * inventa un número a nadie. Sin presupuesto cargado no se avisa nada y el
   * cliente funciona como siempre.
   *
   * Al cruzarlo se MARCA en el panel del operador; nunca se pausa el agente.
   * Cortarle la atención a un cliente que está vendiendo cuesta más que la
   * factura — la misma razón por la que un 429 no pausa la credencial.
   *
   * Se marca en el panel y no se manda por WhatsApp porque **el presupuesto
   * es del operador, no del cliente**: el que decide qué hacer con el gasto
   * es quien paga la cuenta del proveedor.
   *
   * En centavos y entero: un `float` para plata acumula error, y acá el
   * número se compara contra un umbral que alguien eligió a mano.
   */
  aiBudgetCents: integer("ai_budget_cents"),
});

export const member = pgTable("member", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("member"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const invitation = pgTable("invitation", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role"),
  status: text("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at").notNull(),
  inviterId: text("inviter_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

/* ============================================================
 * Dominio (toda tabla lleva organization_id NOT NULL + índice org-first)
 * ============================================================ */

export const contact = pgTable(
  "contact",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /**
     * Llave de resolución WhatsApp (003): teléfono normalizado (521→52) o
     * `bsuid:<id>` cuando Meta no manda wa_id. Estable de por vida.
     */
    /**
     * 014: canal por el que vive este contacto. Aditivo y con default: toda
     * fila existente sigue significando exactamente lo mismo.
     */
    channel: text("channel", { enum: ["whatsapp", "instagram", "messenger", "tiktok"] })
      .notNull()
      .default("whatsapp"),
    /**
     * Llave de resolucion. WhatsApp: telefono normalizado (521 a 52) o
     * `bsuid:<id>`. Instagram (014): `ig:<IGSID>`. Estable de por vida.
     * El nombre `wa_identity` se conserva porque es contrato publicado:
     * `/api/bot/context?waIdentity=...` lo recibe y lo devuelve, y hay
     * cerebros externos que dependen de el.
     */
    waIdentity: text("wa_identity").notNull(),
    /** Teléfono como ATRIBUTO opcional (003): falta en contactos BSUID. */
    phone: text("phone"),
    /** Business-Scoped User ID si se conoce (003). */
    waUserId: text("wa_user_id"),
    name: text("name").notNull(),
    /**
     * Quién puso este nombre.
     *
     * `perfil` = lo trajo WhatsApp y puede seguir actualizandose solo;
     * `manual` = lo escribio una persona en el CRM y NADIE lo pisa.
     *
     * Existe porque las dos cosas se necesitan a la vez: un contacto que
     * cambia su nombre de WhatsApp tiene que reflejarse (#51), y el operador
     * que renombro a alguien como "Juan - obra Polanco" no puede perder ese
     * trabajo con el siguiente mensaje.
     */
    nameSource: text("name_source", { enum: ["perfil", "manual"] })
      .notNull()
      .default("perfil"),
    notes: text("notes"),
    /**
     * Ficha de calificación que levanta un cerebro externo por
     * `PUT /api/bot/ficha`. Es un objeto libre a propósito: los datos que
     * importan de un lead los define cada negocio (una clínica querrá
     * "tratamiento", una constructora "metros"), y cablearlos como columnas
     * obligaría a migrar el CRM cada vez que alguien cambia su cuestionario.
     * Merge campo a campo; `null` explícito borra la clave.
     */
    ficha: jsonb("ficha").$type<Record<string, unknown>>(),
    /**
     * De dónde salió el prospecto. NULL = nadie la capturó, y entonces la API
     * la deduce. Así no hace falta backfill ni marcar en falso los contactos
     * que ya existían.
     */
    source: text("source", {
      enum: ["anuncio", "organico", "referido", "conocido", "otro"],
    }),
    /**
     * 027 — El agente no le responde a esta persona: clientes, miembros,
     * proveedores — gente a la que el dueño quiere atender él mismo.
     *
     * Vive en el CONTACTO y no solo en la conversación porque un contacto
     * importado todavía no tiene conversación (no se crean hilos vacíos), y
     * porque al eliminar una conversación (026) la siguiente nacería con el
     * agente encendido. La conversación lo hereda al crearse
     * (`getOrCreateConversation`); después manda el interruptor de la Bandeja.
     */
    aiPaused: boolean("ai_paused").notNull().default(false),
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    // 014: el canal entra en la llave. Sin el, un IGSID que coincidiera con
    // un telefono normalizado mezclaria dos personas en silencio.
    uniqueIndex("contact_org_channel_identity_uq").on(
      t.organizationId,
      t.channel,
      t.waIdentity
    ),
    index("contact_org_wa_user_id_idx").on(t.organizationId, t.waUserId),
    index("contact_org_name_idx").on(t.organizationId, t.name),
  ]
);

export const pipelineStage = pgTable(
  "pipeline_stage",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    /** open = etapa normal · won / lost = anclas no borrables */
    kind: text("kind", { enum: ["open", "won", "lost"] })
      .notNull()
      .default("open"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("stage_org_pos_idx").on(t.organizationId, t.position)]
);

export const lead = pgTable(
  "lead",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    stageId: text("stage_id")
      .notNull()
      .references(() => pipelineStage.id),
    position: integer("position").notNull().default(0),
    /**
     * Monto de la negociación en CENTAVOS ENTEROS. NULL = nadie lo capturó, que
     * no es lo mismo que cero: un trato sin monto no vale $0, simplemente no se
     * sabe, y el tablero lo dice con palabras en vez de sumar un cero.
     */
    amountCents: integer("amount_cents"),
    /** Moneda del monto; la del negocio al capturarlo (Ajustes → Marca). */
    currency: text("currency"),
    /**
     * Prioridad de cierre. NULL = nadie la ha decidido, que NO es lo mismo que
     * "media": nada la escribe automáticamente, así que el dueño puede confiar
     * en que lo que ve es lo que él puso.
     */
    priority: text("priority", { enum: ["alta", "media", "baja"] }),
    priorityUpdatedAt: timestamp("priority_updated_at"),
    lastActivityAt: timestamp("last_activity_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lead_contact_uq").on(t.contactId),
    index("lead_org_stage_idx").on(t.organizationId, t.stageId, t.position),
  ]
);

/**
 * Bitácora de movimientos de etapa: append-only. Nada se actualiza ni se borra;
 * corregir un dato es agregar un movimiento nuevo.
 *
 * Es el cimiento de todo lo histórico: sin ella el CRM solo sabe dónde está
 * cada lead HOY, y "¿cuánto cerré en julio?" no tiene respuesta.
 *
 * Regla dura: la ÚNICA puerta que escribe aquí —y que escribe `lead.stage_id`—
 * es `src/server/leads/stage-history.ts`. Un unit test de vigilancia falla si
 * aparece otra escritura, porque un camino que mueva el lead sin registrar el
 * evento no truena: solo hace que las gráficas mientan meses después.
 */
export const leadStageEvent = pgTable(
  "lead_stage_event",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => lead.id, { onDelete: "cascade" }),
    /** Denormalizado a propósito: casi toda agregación cruza con el contacto,
     *  y el join extra se pagaría en cada consulta. */
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    /** NULL = el lead nació en `toStage` (evento de creación). */
    fromStageId: text("from_stage_id").references(() => pipelineStage.id, {
      onDelete: "set null",
    }),
    fromStageName: text("from_stage_name"),
    toStageId: text("to_stage_id").references(() => pipelineStage.id, {
      onDelete: "set null",
    }),
    /** Snapshots: sobreviven al renombre y al borrado de la etapa, para que
     *  reorganizar el tablero de hoy no reescriba el embudo del pasado. */
    toStageName: text("to_stage_name").notNull(),
    toStageKind: text("to_stage_kind", { enum: ["open", "won", "lost"] })
      .notNull()
      .default("open"),
    /** Cuándo PASÓ (no cuándo se registró). */
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    /** NULL = no lo movió una persona (bot, sistema, migración). */
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    source: text("source", {
      enum: ["dueno", "bot", "sistema", "migracion"],
    })
      .notNull()
      .default("dueno"),
    /** true = fecha SEMBRADA en la migración, no observada. Cuenta para los
     *  totales pero jamás para promedios de tiempo. */
    approximate: boolean("approximate").notNull().default(false),
    lossReason: text("loss_reason", {
      enum: [
        "precio",
        "no_es_perfil",
        "sin_presupuesto",
        "eligio_otro",
        "nunca_contesto",
        "otro",
      ],
    }),
    lossNote: text("loss_note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("lse_org_occurred_idx").on(t.organizationId, t.occurredAt),
    index("lse_lead_occurred_idx").on(t.leadId, t.occurredAt),
    index("lse_org_kind_occurred_idx").on(
      t.organizationId,
      t.toStageKind,
      t.occurredAt
    ),
    // Perder un trato sin motivo es imposible a nivel de BASE, no por
    // disciplina de cada ruta. La excepción es la siembra de la migración: no
    // puede inventar un motivo que nadie capturó.
    check(
      "lse_loss_reason_ck",
      sql`${t.toStageKind} <> 'lost' OR ${t.approximate} = true OR ${t.lossReason} IS NOT NULL`
    ),
  ]
);

export const conversation = pgTable(
  "conversation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    /** Conversación del Laboratorio: jamás toca la API de WhatsApp. */
    isTest: boolean("is_test").notNull().default(false),
    /**
     * 014: canal de la conversacion. Denormalizado del contacto a proposito:
     * el ruteo de salida y el filtro de la bandeja lo leen en cada mensaje.
     */
    channel: text("channel", { enum: ["whatsapp", "instagram", "messenger", "tiktok"] })
      .notNull()
      .default("whatsapp"),
    /**
     * 014: identificador del hilo en la plataforma de origen. Zernio entrega
     * un conversationId opaco ("no asumas su formato") que hace falta para
     * responder; WhatsApp no lo necesita y queda null.
     */
    channelThreadRef: text("channel_thread_ref"),
    aiEnabled: boolean("ai_enabled").notNull().default(true),
    handoffAt: timestamp("handoff_at"),
    handoffReason: text("handoff_reason", {
      // 008: manual_reply = el dueño respondió desde la app del teléfono.
      // hostilidad = el lead se puso agresivo y el agente se retiró.
      enum: [
        "cliente",
        "modelo",
        "error",
        "ventana",
        "hostilidad",
        "manual_reply",
      ],
    }),
    /**
     * 117: POR QUÉ escaló, en palabras del modelo ("quiere visitar la
     * propiedad", "un proveedor espera respuesta por pagos"). El modelo ya lo
     * escribía —`handoff.reason` en `actions.ts`— y se descartaba. Guardarlo
     * da la categoría del aviso sin mantener ninguna lista de categorías.
     * NULL cuando la escalada no vino del modelo.
     */
    handoffNote: text("handoff_note"),
    /**
     * 119 — Quién se hizo cargo, y cuándo.
     *
     * La banderita roja dice «esta conversación espera»; esto dice «ya la
     * tomé yo». Sin eso, dos personas del equipo le escriben al mismo cliente
     * —o peor, las dos suponen que la tomó la otra y no le escribe nadie—.
     *
     * No se borra al reactivar la IA: es historia de quién atendió, no un
     * estado del agente.
     */
    takenBy: text("taken_by"),
    /**
     * El nombre al momento de tomarla, copiado a propósito. Es historia: si
     * mañana esa persona se cambia el nombre o deja el equipo, «la tomó Ana a
     * las 14:02» sigue siendo cierto. Además evita cruzar con la tabla de
     * usuarios en la consulta de la bandeja, que se pide todo el tiempo.
     */
    takenByName: text("taken_by_name"),
    takenAt: timestamp("taken_at"),
    lastInboundAt: timestamp("last_inbound_at"),
    lastMessageAt: timestamp("last_message_at"),
    unreadCount: integer("unread_count").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    // Una conversación real por contacto; las de prueba no compiten.
    uniqueIndex("conversation_org_contact_real_uq")
      .on(t.organizationId, t.contactId)
      .where(sql`${t.isTest} = false`),
    index("conversation_org_last_idx").on(t.organizationId, t.lastMessageAt),
  ]
);

export const message = pgTable(
  "message",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    /** ID de WhatsApp — UNIQUE (idempotencia). Nullable en salientes de prueba. */
    waMessageId: text("wa_message_id").unique(),
    direction: text("direction", { enum: ["in", "out"] }).notNull(),
    type: text("type").notNull().default("text"),
    text: text("text"),
    status: text("status", {
      enum: ["pending", "sent", "delivered", "read", "failed"],
    })
      .notNull()
      .default("pending"),
    error: text("error"),
    aiGenerated: boolean("ai_generated").notNull().default(false),
    /**
     * 008 — Origen del saliente: IA (bot), operador del CRM, manual desde la
     * app de WhatsApp Business del teléfono (echo), o plantilla. En entrantes
     * queda el default y la UI lo ignora.
     */
    origin: text("origin", {
      enum: ["ai", "operator", "manual", "template"],
    })
      .notNull()
      .default("operator"),
    /** 008 — Adjunto del mensaje (imagen, doc, ubicación…), si lo hay. */
    mediaAssetId: text("media_asset_id").references(() => mediaAsset.id, {
      onDelete: "set null",
    }),
    waTimestamp: timestamp("wa_timestamp"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("message_org_conv_idx").on(
      t.organizationId,
      t.conversationId,
      t.createdAt
    ),
    /**
     * 176 — La vista previa de la bandeja («el último mensaje de cada
     * conversación») filtra SOLO por conversación, y el índice de arriba
     * empieza por organización: Postgres no lo usaba y leía la tabla entera
     * una vez por conversación en cada refresco. En Blulory (1.098
     * conversaciones, varios vendedores con la bandeja abierta) eso fueron
     * 25 millones de lecturas completas, la CPU del servidor al 100% y la
     * app colgada el 26-dic-2026. Con este índice la vista previa es una
     * lectura de una fila.
     */
    index("message_conv_created_idx").on(t.conversationId, t.createdAt.desc()),
  ]
);

/**
 * 008 — Adjuntos: archivo (imagen/video/audio/documento/sticker) copiado al
 * volumen local (`MEDIA_DIR`) o contenido estructurado (location/contacts) en
 * `payload`. Meta expira sus archivos (~30 días): el disco propio es la
 * fuente durable (constitución II: sin S3/R2).
 */
export const mediaAsset = pgTable(
  "media_asset",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: [
        "image",
        "video",
        "audio",
        "document",
        "sticker",
        "location",
        "contacts",
      ],
    }).notNull(),
    /** media id de Graph (entrantes/salientes subidos); NULL en location/contacts. */
    waMediaId: text("wa_media_id"),
    mimeType: text("mime_type"),
    fileName: text("file_name"),
    fileSize: integer("file_size"),
    caption: text("caption"),
    /** location {latitude, longitude, name?, address?} o contacts (subset). */
    payload: jsonb("payload"),
    /**
     * 149 — De dónde bajarlo cuando NO viene de Graph.
     *
     * Zernio entrega el adjunto como una URL temporal en vez de un media id,
     * así que `wa_media_id` queda en null y `ensureAssetAvailable()` no tenía
     * de dónde agarrarse: en los clientes por Zernio el archivo no se guardaba
     * nunca. Se conserva la URL —aunque caduque— porque permite reintentar
     * mientras siga viva y, cuando falla, deja ver QUÉ se intentó bajar en vez
     * de un `failed` mudo.
     */
    sourceUrl: text("source_url"),
    /** Ruta relativa dentro de MEDIA_DIR; NULL si aún no descargado o no aplica. */
    storagePath: text("storage_path"),
    fetchStatus: text("fetch_status", {
      enum: ["available", "pending", "failed"],
    })
      .notNull()
      .default("pending"),
    fetchError: text("fetch_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("media_asset_org_idx").on(t.organizationId, t.createdAt),
    index("media_asset_wa_media_idx").on(t.waMediaId),
  ]
);

/**
 * 166 — Los archivos que el negocio reparte: su catálogo, su brochure, su menú.
 *
 * TABLA APARTE Y NO UNA MARCA SOBRE `mediaAsset`: un `mediaAsset` es algo que
 * pasó UNA vez en una conversación —la foto que mandó un cliente—, y esto es
 * algo que el negocio manda MUCHAS. Mezclarlos obligaría a filtrar los
 * adjuntos ajenos en cada listado, y un olvido ahí publica el adjunto de
 * alguien. Los bytes sí se reusan: `mediaAssetId` apunta al archivo guardado.
 */
export const archivoDelNegocio = pgTable(
  "archivo_del_negocio",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** El nombre con el que lo pide la gente y con el que el agente lo busca. */
    nombre: text("nombre").notNull(),
    mediaAssetId: text("media_asset_id")
      .notNull()
      .references(() => mediaAsset.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("archivo_negocio_org_idx").on(t.organizationId, t.createdAt),
    /**
     * Dos archivos con el MISMO nombre en una organización vuelven ambiguo el
     * pedido, y la ambigüedad es justo el caso peligroso: un cliente tiene un
     * catálogo con precios y otro sin. Se impide al crear, no al enviar.
     *
     * En minúsculas porque «Catálogo 2027» y «catálogo 2027» son el mismo
     * nombre para quien lo pide por chat.
     */
    uniqueIndex("archivo_negocio_org_nombre_uq").on(
      t.organizationId,
      sql`lower(${t.nombre})`
    ),
  ]
);

/**
 * Credenciales del canal de WhatsApp.
 *
 * 139 — `source` distingue los DOS transportes del MISMO canal, igual que en
 * `messenger_credentials`: `meta` es la Cloud API directa (la de siempre, el
 * default, y por eso nadie que ya esté conectado cambia de comportamiento), y
 * `zernio` es la API unificada.
 *
 * Por qué hacen falta dos: para que un número que ya vive en la app WhatsApp
 * Business siga viviendo ahí (Coexistencia) hace falta el Embedded Signup de
 * un Tech Provider. Mientras ChronosLead no lo sea, el Tech Provider es
 * Zernio — y Zernio NO entrega las credenciales de Meta, solo el `accountId`
 * de la cuenta en su lado. De ahí que `waba_id` y `phone_number_id` sean
 * opcionales: en modo Zernio no existen, y exigirlos era lo que dejaba este
 * camino fuera del producto.
 */
export const metaCredentials = pgTable(
  "meta_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** De dónde vienen los mensajes: API unificada o Cloud API propia. */
    source: text("source", { enum: ["zernio", "meta"] })
      .notNull()
      .default("meta"),
    /**
     * 139 — Opcionales: solo el transporte `meta` los conoce. El webhook de
     * Meta enruta por `phone_number_id`; el de Zernio, por `account_ref`.
     */
    wabaId: text("waba_id"),
    phoneNumberId: text("phone_number_id"),
    /** Zernio: `accountId` de la cuenta conectada. Meta directo: null. */
    accountRef: text("account_ref"),
    displayPhoneNumber: text("display_phone_number"),
    verifiedName: text("verified_name"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /** 139 — Secreto HMAC de las entregas de Zernio, cifrado como el token. */
    webhookSecretCipher: text("webhook_secret_cipher"),
    webhookSecretIv: text("webhook_secret_iv"),
    webhookSecretTag: text("webhook_secret_tag"),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("meta_credentials_org_uq").on(t.organizationId),
    // El webhook de Meta enruta por phone_number_id: único en la instancia.
    // Postgres admite varios NULL en un índice único, así que las filas en
    // modo Zernio (que no lo tienen) no se estorban entre sí.
    uniqueIndex("meta_credentials_phone_uq").on(t.phoneNumberId),
    // 139 — El de Zernio enruta por account_ref: mismo trato, mismo motivo.
    uniqueIndex("meta_credentials_account_ref_uq").on(t.accountRef),
  ]
);

/**
 * 014 - Credenciales del canal de Instagram. Tabla explicita (no un jsonb
 * generico) porque unas credenciales tienen forma fija y conocida: asi
 * conservan tipado e indices. El token se cifra con los mismos helpers que el
 * de WhatsApp; un segundo mecanismo de cifrado seria un segundo mecanismo que
 * auditar.
 */
export const instagramCredentials = pgTable(
  "instagram_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** De donde vienen los mensajes: API unificada o app propia de Meta. */
    source: text("source", { enum: ["zernio", "meta"] }).notNull(),
    /** IG_ID del perfil profesional: por el enruta el webhook. */
    igUserId: text("ig_user_id").notNull(),
    /** Zernio: accountId de la cuenta conectada. Meta directo: null. */
    accountRef: text("account_ref"),
    username: text("username"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * 030 — Obsoleta: el secreto iba en claro. Nada la escribe; el arranque
     * la cifra en las columnas de abajo y la deja en nulo. Se quita en una
     * versión mayor (spec 030, D6).
     */
    webhookSecret: text("webhook_secret"),
    /** 030 — Secreto HMAC de las entregas de Zernio, cifrado como el token. */
    webhookSecretCipher: text("webhook_secret_cipher"),
    webhookSecretIv: text("webhook_secret_iv"),
    webhookSecretTag: text("webhook_secret_tag"),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("instagram_credentials_org_uq").on(t.organizationId),
    uniqueIndex("instagram_credentials_ig_user_uq").on(t.igUserId),
    index("instagram_credentials_account_ref_idx").on(t.accountRef),
  ]
);

/**
 * 017 — Credenciales del canal de Messenger: la página de Facebook y su token
 * de acceso, cifrado con el mismo AES-256-GCM que los demás. Tabla propia y
 * explícita, como la de Instagram: unas credenciales tienen forma fija y
 * conocida, y esconderlas en un jsonb perdería el tipado y los índices.
 */
export const messengerCredentials = pgTable(
  "messenger_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** De donde vienen los mensajes: API unificada o app propia de Meta. */
    source: text("source", { enum: ["zernio", "meta"] })
      .notNull()
      .default("meta"),
    /**
     * ID de la página de Facebook: por él enruta el webhook de Meta
     * (`entry[].id`). En modo Zernio puede no conocerse — ahí enruta
     * `account_ref` — así que es opcional.
     */
    pageId: text("page_id"),
    pageName: text("page_name"),
    /** Zernio: accountId de la cuenta conectada. Meta directo: null. */
    accountRef: text("account_ref"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * 030 — Obsoleta: el secreto iba en claro. Nada la escribe; el arranque
     * la cifra en las columnas de abajo y la deja en nulo. Se quita en una
     * versión mayor (spec 030, D6).
     */
    webhookSecret: text("webhook_secret"),
    /** 030 — Secreto HMAC de las entregas de Zernio, cifrado como el token. */
    webhookSecretCipher: text("webhook_secret_cipher"),
    webhookSecretIv: text("webhook_secret_iv"),
    webhookSecretTag: text("webhook_secret_tag"),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("messenger_credentials_org_uq").on(t.organizationId),
    uniqueIndex("messenger_credentials_page_uq").on(t.pageId),
    index("messenger_credentials_account_ref_idx").on(t.accountRef),
  ]
);

/**
 * 022 — Credenciales del canal de TikTok.
 *
 * TikTok no abre su API de mensajes a una app propia como hace Meta: llega por
 * la API unificada de Zernio. `source` existe, con un solo valor, para que una
 * fuente futura no pida otra migración (mismo patrón que
 * `messenger_credentials`).
 */
export const tiktokCredentials = pgTable(
  "tiktok_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["zernio"] }).notNull().default("zernio"),
    /** `accountId` de la cuenta en Zernio: por él enruta el webhook. */
    accountRef: text("account_ref").notNull(),
    /** Usuario de TikTok, solo para enseñarlo en Ajustes. */
    username: text("username"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * 030 — Obsoleta: el secreto iba en claro. Nada la escribe; el arranque
     * la cifra en las columnas de abajo y la deja en nulo. Se quita en una
     * versión mayor (spec 030, D6).
     */
    webhookSecret: text("webhook_secret"),
    /** 030 — Secreto HMAC de las entregas de Zernio, cifrado como el token. */
    webhookSecretCipher: text("webhook_secret_cipher"),
    webhookSecretIv: text("webhook_secret_iv"),
    webhookSecretTag: text("webhook_secret_tag"),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tiktok_credentials_org_uq").on(t.organizationId),
    uniqueIndex("tiktok_credentials_account_ref_uq").on(t.accountRef),
  ]
);

export const agentProfile = pgTable(
  "agent_profile",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(false),
    name: text("name").notNull().default("Asistente"),
    tone: text("tone"),
    instructions: text("instructions"),
    escalationRules: text("escalation_rules"),
    greeting: text("greeting"),
    /**
     * 171 — Qué datos espera este negocio de cada persona, para que el agente
     * sepa qué guardar y el aviso de cita sepa qué nombrar cuando falta.
     *
     * `[{"clave":"grado","etiqueta":"Grado"}]`. Vacío o nulo = este negocio no
     * espera nada, el agente no guarda ficha y el aviso sale como siempre. No
     * se cablean campos de colegio en el producto: Cerritos espera alumno y
     * grado, Jerovia no tiene ni uno ni otro.
     */
    fichaEsperada: jsonb("ficha_esperada"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("agent_profile_org_uq").on(t.organizationId)]
);

export const kbEntry = pgTable(
  "kb_entry",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["qa", "block"] }).notNull(),
    question: text("question"),
    answer: text("answer"),
    content: text("content"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("kb_org_idx").on(t.organizationId)]
);

export const template = pgTable(
  "template",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    language: text("language").notNull(),
    category: text("category").notNull(),
    body: text("body").notNull(),
    status: text("status", {
      enum: ["draft", "pending", "approved", "rejected"],
    })
      .notNull()
      .default("draft"),
    rejectionReason: text("rejection_reason"),
    waTemplateId: text("wa_template_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("template_org_name_lang_uq").on(
      t.organizationId,
      t.name,
      t.language
    ),
  ]
);

export const agentTestRun = pgTable(
  "agent_test_run",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["running", "done", "failed"] })
      .notNull()
      .default("running"),
    score: integer("score"),
    error: text("error"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    finishedAt: timestamp("finished_at"),
  },
  (t) => [
    // Lock de concurrencia en BD: máximo 1 corrida activa por organización.
    uniqueIndex("test_run_org_running_uq")
      .on(t.organizationId)
      .where(sql`${t.status} = 'running'`),
    index("test_run_org_idx").on(t.organizationId, t.startedAt),
  ]
);

/* ============================================================
 * 015 — Motor de agenda (detrás de la bandera AGENDA)
 *
 * Las tablas se crean SIEMPRE, encendida o apagada la bandera: una tabla
 * vacía es inerte, y a cambio todas las instancias del mundo comparten la
 * misma estructura y la misma cadena de migraciones (ADR-001).
 * ============================================================ */

/** Configuración de la agenda del negocio: una fila por organización. */
export const calendarSettings = pgTable(
  "calendar_settings",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** `{"mon":[{"start":"09:00","end":"18:00"}]}` — hora de PARED, no UTC. */
    weeklyHours: jsonb("weekly_hours").notNull(),
    slotMinutes: integer("slot_minutes").notNull().default(30),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    minNoticeHours: integer("min_notice_hours").notNull().default(2),
    maxDaysAhead: integer("max_days_ahead").notNull().default(7),
    timezone: text("timezone").notNull().default("America/Mexico_City"),
    /**
     * Cómo se entrega la reunión. `enlace-fijo` no habla con nadie: es el
     * default y la razón de que encender la agenda no exija terceros.
     * Un fork agrega el suyo al catálogo del código sin tocar esta columna.
     */
    connector: text("connector").notNull().default("enlace-fijo"),
    /** Sala fija del conector `enlace-fijo`; null ⇒ citas sin link. */
    meetingLink: text("meeting_link"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("calendar_settings_org_uq").on(t.organizationId)]
);

/* ============================================================
 * 151 — Lo que el agente le puede preguntar al sistema DEL NEGOCIO.
 *
 * Hasta acá ninguna acción del agente llamaba a un servicio externo. Lo pidió
 * The Student Store: los padres preguntan todos los días cuánto saldo le queda
 * a su hijo, y eso vive en la base del cliente, detrás de un webhook de n8n.
 *
 * Se guarda como CAPACIDAD GENERAL y no como «conector de saldo»: cualquier
 * negocio puede enseñarle al agente a preguntarle algo a su propio sistema —un
 * saldo, el estado de un pedido, si una factura está paga—. Sin fila acá, la
 * acción no existe y el prompt no la nombra.
 * ============================================================ */

export const consultaExterna = pgTable(
  "consulta_externa",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Cómo la llama el negocio: «el saldo del alumno». */
    name: text("name").notNull(),
    /**
     * Cuándo usarla, en palabras. Viaja al prompt: es lo que deja que el
     * modelo decida sin que el motor sepa de cantinas ni de cédulas.
     */
    criterio: text("criterio"),
    /** Qué dato hay que capturarle al cliente: «el número de cédula». */
    datoPedido: text("dato_pedido").notNull(),
    url: text("url").notNull(),
    method: text("method", { enum: ["GET", "POST"] })
      .notNull()
      .default("POST"),
    /** Nombre del campo que se manda: `student_ci` en el de Store. */
    requestField: text("request_field").notNull(),
    /** Dónde viene la respuesta: `answer` en el de Store. */
    responseField: text("response_field").notNull(),
    /** Cabecera de autenticación: su nombre va plano, su valor NO. */
    authHeader: text("auth_header"),
    /** Cifrado en reposo (AES-256-GCM), como toda credencial. */
    authValueEnc: text("auth_value_enc"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("consulta_externa_org_uq").on(t.organizationId)]
);

/* ============================================================
 * 146 — Agenda por recurso: quién atiende, cada uno con su propia agenda.
 *
 * Sin filas aquí la agenda es la de siempre: UN recurso implícito por
 * organización. El diseño viene de la vertical `barberia` del paquete de
 * Kevin (MIT, uso autorizado el 30-10-2026); lo que cambia es que allá la
 * instancia entera era de un giro, y aquí cada organización decide sola.
 *
 * NO se trae `agenda_service` (catálogo con duración y precio). Cerritos
 * agenda dos entrevistas de 30 minutos que no se cobran, y una pantalla de
 * precios que nadie llena es trabajo que todavía no hace falta. Entra con su
 * propia migración aditiva el día que un cliente la pida.
 * ============================================================ */

/** Quién atiende: una directora, un barbero, una cabina. Con su agenda. */
export const agendaResource = pgTable(
  "agenda_resource",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Mismo formato que `calendar_settings.weekly_hours`; NULL = el del negocio. */
    weeklyHours: jsonb("weekly_hours"),
    /** Clave de la paleta (`src/lib/resource-colors.ts`); NULL = automático. */
    color: text("color"),
    /**
     * 146 — Cuándo corresponde ESTE recurso, en palabras. Viaja al prompt y es
     * lo que deja que el agente elija sin que el motor sepa de colegios:
     * «cuando el alumno va de 4.º grado en adelante».
     */
    criterio: text("criterio"),
    /**
     * 146 — A quién avisar de las citas de este recurso, ADEMÁS del
     * destinatario de la organización. `[{"phone":"595...","name":"Mariel"}]`.
     *
     * Van aquí y no en una tabla aparte porque son del recurso —si se borra,
     * se van con él— y son dos o tres, no una colección que se consulte.
     */
    avisos: jsonb("avisos"),
    /** Inactivo = no se ofrece; sus citas siguen en la agenda. */
    active: boolean("active").notNull().default(true),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("agenda_resource_org_pos_idx").on(t.organizationId, t.position)]
);

/**
 * La cita. Una sola tabla para sesiones y bloqueos manuales: un bloqueo es
 * una cita sin contacto que ocupa agenda igual.
 */
export const booking = pgTable(
  "booking",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["session", "block"] })
      .notNull()
      .default("session"),
    status: text("status", {
      enum: ["agendada", "realizada", "no_show", "cancelada"],
    })
      .notNull()
      .default("agendada"),
    /**
     * 170 — `landing` es la familia agendando sola desde la página pública.
     * Se distingue de `manual` —la cargó alguien del equipo— para poder medir
     * en Resultados por dónde entra cada entrevista.
     */
    source: text("source", { enum: ["manual", "ai", "landing"] })
      .notNull()
      .default("manual"),
    contactId: text("contact_id").references(() => contact.id, {
      onDelete: "cascade",
    }),
    conversationId: text("conversation_id").references(() => conversation.id, {
      onDelete: "set null",
    }),
    leadId: text("lead_id").references(() => lead.id, { onDelete: "set null" }),
    /** Instante UTC. El horario semanal es de pared; esto ya está resuelto. */
    scheduledAt: timestamp("scheduled_at").notNull(),
    /** Capturada al crear: cambiar la configuración no reescribe el pasado. */
    durationMinutes: integer("duration_minutes").notNull(),
    /**
     * Con qué conector nació la ENTREGA. Reprogramar y cancelar hablan con
     * ESTE, no con el activo: si el negocio cambia de proveedor, las citas ya
     * confirmadas siguen viviendo donde se crearon.
     */
    connector: text("connector"),
    /** Id de la reunión/evento en el proveedor; null en `enlace-fijo`. */
    externalRef: text("external_ref"),
    /**
     * El link que se le dio al cliente. Se COPIA, no se lee de la
     * configuración: la cita es un hecho histórico, no una vista del presente.
     */
    meetingLink: text("meeting_link"),
    /**
     * El proveedor falló al crear la reunión. La cita existe igual —un tercero
     * caído no cuesta la conversión— y el operador reintenta desde "Citas".
     */
    linkPending: boolean("link_pending").notNull().default(false),
    /** Conversación del Laboratorio: jamás llama a un conector real. */
    isTest: boolean("is_test").notNull().default(false),
    notes: text("notes"),
    /**
     * 146 — Con quién es la cita. NULL = la agenda única de siempre, y es lo
     * que tienen todas las citas anteriores a esta spec.
     *
     * Un BLOQUEO sin recurso ocupa a TODOS los recursos: las vacaciones son
     * del negocio, no de una persona.
     */
    resourceId: text("resource_id").references(() => agendaResource.id, {
      onDelete: "set null",
    }),
    /**
     * 142 — Cuándo salió cada recordatorio. Son la IDEMPOTENCIA del barrido:
     * el worker corre cada pocos minutos y, sin esta marca, mandaría el mismo
     * recordatorio en cada vuelta. Van en la cita y no en una tabla aparte
     * porque pertenecen a la cita: si se cancela, se van con ella.
     *
     * Nulas también después de reprogramar: mover la cita vuelve a dejarlas en
     * null a propósito, porque el recordatorio del horario viejo ya no sirve.
     */
    /**
     * 171 — Los datos de ESTA cita, no los del contacto.
     *
     * El caso que lo decidió: un encargado con dos hijos son dos entrevistas,
     * y la ficha del contacto es una sola — la segunda le pisaba los datos a
     * la primera. Para un colegio la ficha es por alumno aunque el padre sea
     * el mismo, así que lo del alumno vive acá y lo del encargado sigue en el
     * contacto, que es la misma persona siempre.
     *
     * Se copia al agendar: la cita queda con lo que era verdad ese día.
     */
    datos: jsonb("datos"),
    reminderTeamAt: timestamp("reminder_team_at"),
    reminderClientAt: timestamp("reminder_client_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("booking_org_when_idx").on(t.organizationId, t.scheduledAt),
    index("booking_org_status_idx").on(t.organizationId, t.status),
    index("booking_org_resource_when_idx").on(
      t.organizationId,
      t.resourceId,
      t.scheduledAt
    ),
    /**
     * Anti doble-booking ATÓMICO. La re-validación al confirmar deja una
     * ventana entre leer y escribir; esto la cierra en la BASE: dos
     * confirmaciones simultáneas del mismo instante no pueden ganar las dos, y
     * la perdedora recibe un 23505 que el servicio traduce a `slot_taken` con
     * alternativas frescas. Las citas de prueba quedan fuera: no consumen la
     * agenda real.
     *
     * 146 — Ahora es POR RECURSO: dos directores sí pueden atender a la misma
     * hora. Sin recurso, `coalesce` devuelve '' y el índice es EXACTAMENTE el
     * de antes — por eso una organización sin recursos no nota nada.
     *
     * Los solapes que un índice no puede ver (una cita de 60 min que pisa la
     * de las 17:30) los cierra la re-validación con `pg_advisory_xact_lock`
     * por recurso, en `agenda/service.ts`.
     */
    uniqueIndex("booking_org_resource_active_slot_uq")
      .on(t.organizationId, sql`coalesce(${t.resourceId}, '')`, t.scheduledAt)
      .where(
        sql`${t.status} in ('agendada','realizada') and ${t.isTest} = false`
      ),
  ]
);

/**
 * La memoria de lo ofrecido. Es lo que hace verificable el requisito
 * innegociable: sin fila aquí, no hay reserva.
 *
 * Vive en el CRM y no en quien conduce la conversación porque Vocero promete
 * "conecta TU propio cerebro": con la garantía del lado del cliente, cualquier
 * cerebro podría reservar un instante que jamás se ofreció y el CRM lo
 * aceptaría.
 */
export const offeredSlot = pgTable(
  "offered_slot",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    startUtc: timestamp("start_utc").notNull(),
    /** La etiqueta EXACTA que se le mostró al cliente. */
    label: text("label").notNull(),
    /**
     * 146 — De QUÉ recurso era este hueco. NULL = la agenda única.
     *
     * Sin esto, la garantía del 015 se quedaría a mitad de camino: el hueco
     * ofrecido para Mariel podría reservarse en la agenda de Rodrigo, que
     * quizás esté ocupado a esa hora. El instante ofrecido y el recurso son
     * una sola promesa, no dos.
     */
    resourceId: text("resource_id").references(() => agendaResource.id, {
      onDelete: "cascade",
    }),
    offeredAt: timestamp("offered_at").notNull().defaultNow(),
  },
  (t) => [index("offered_slot_conv_idx").on(t.conversationId, t.startUtc)]
);

/**
 * Credenciales del conector Zoom (app Server-to-Server del propio negocio).
 * Tabla explícita como las de WhatsApp e Instagram: unas credenciales tienen
 * forma fija y conocida, y así conservan tipado e índices. El secreto se cifra
 * con los mismos helpers; un segundo mecanismo sería otro que auditar.
 */
export const zoomCredentials = pgTable(
  "zoom_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    clientId: text("client_id").notNull(),
    secretCipher: text("secret_cipher").notNull(),
    secretIv: text("secret_iv").notNull(),
    secretTag: text("secret_tag").notNull(),
    /** `error` SE ESCRIBE cuando el proveedor rechaza la autenticación. */
    status: text("status", { enum: ["connected", "error"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("zoom_credentials_org_uq").on(t.organizationId)]
);

/**
 * Credenciales del conector Google (Calendar + Meet), de la app de Google
 * Cloud del propio negocio. DOS secretos cifrados: el client secret y el
 * refresh token pegado una sola vez.
 */
export const googleCredentials = pgTable(
  "google_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    clientSecretCipher: text("client_secret_cipher").notNull(),
    clientSecretIv: text("client_secret_iv").notNull(),
    clientSecretTag: text("client_secret_tag").notNull(),
    refreshTokenCipher: text("refresh_token_cipher").notNull(),
    refreshTokenIv: text("refresh_token_iv").notNull(),
    refreshTokenTag: text("refresh_token_tag").notNull(),
    calendarId: text("calendar_id").notNull().default("primary"),
    status: text("status", { enum: ["connected", "error"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("google_credentials_org_uq").on(t.organizationId)]
);

export const agentTestCase = pgTable(
  "agent_test_case",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    runId: text("run_id")
      .notNull()
      .references(() => agentTestRun.id, { onDelete: "cascade" }),
    persona: text("persona").notNull(),
    conversationId: text("conversation_id").references(() => conversation.id, {
      onDelete: "set null",
    }),
    transcript: jsonb("transcript"),
    veredicto: text("veredicto", { enum: ["verde", "amarillo", "rojo"] }),
    hallazgos: jsonb("hallazgos"),
    status: text("status", {
      enum: ["pending", "running", "done", "judge_failed"],
    })
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("test_case_run_idx").on(t.runId)]
);

/* ============================================================
 * 016 — Atribución de anuncios y Conversions API
 * (detrás de la bandera ATRIBUCION)
 * ============================================================ */

/**
 * De qué anuncio vino una conversación. El primer referral gana: el UNIQUE de
 * abajo es lo que vuelve idempotente la captura ante los reintentos de Meta,
 * en vez de un "consulta y luego inserta" que dos webhooks simultáneos
 * ganarían los dos.
 */
export const adAttribution = pgTable(
  "ad_attribution",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    /**
     * El identificador del clic en el anuncio. Es la llave de TODO: sin él no
     * hay nada que reportarle a Meta. Nullable porque hay referrals sin clid,
     * y porque sin la bandera ATRIBUCION no se guarda (018): el origen del
     * anuncio se ve siempre, el identificador de clic solo si se atribuye.
     */
    ctwaClid: text("ctwa_clid"),
    sourceId: text("source_id"),
    sourceType: text("source_type"),
    sourceUrl: text("source_url"),
    headline: text("headline"),
    body: text("body"),
    mediaType: text("media_type"),
    /**
     * 157 — Campaña y conjunto, que el `referral` de Meta NUNCA manda.
     *
     * Los resuelve Zernio contra la API de Marketing y los adjunta como
     * `adAttribution` en `conversation.started`. Anulables a propósito: por el
     * camino de la Cloud API directa no existen, y tampoco cuando Zernio no
     * tiene el anuncio sincronizado (`synced:false`). Que falten es normal;
     * que estén es lo que deja agrupar por campaña en vez de por anuncio
     * suelto, que es como se mira la pauta de verdad.
     */
    adName: text("ad_name"),
    campaignId: text("campaign_id"),
    campaignName: text("campaign_name"),
    adSetId: text("ad_set_id"),
    adSetName: text("ad_set_name"),
    /**
     * 018 — La imagen del creativo, copiada del CDN de Meta (su URL caduca en
     * días). Compartida por todas las conversaciones del mismo `source_id`: se
     * descarga una vez por anuncio. Borrar el adjunto deja la fila sin imagen,
     * no apuntando a nada.
     */
    imageAssetId: text("image_asset_id").references(() => mediaAsset.id, {
      onDelete: "set null",
    }),
    /**
     * El referral recortado a sus claves conocidas (018: con cotas de tamaño,
     * y sin `ctwa_clid` si la bandera estaba apagada). Es la póliza contra
     * "Meta agregó un campo", y de aquí se vuelve a leer la URL de la imagen
     * cuando hay que reparar la copia.
     */
    raw: jsonb("raw").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ad_attribution_org_conversation_uq").on(
      t.organizationId,
      t.conversationId
    ),
    index("ad_attribution_org_contact_idx").on(t.organizationId, t.contactId),
    // 018 — la imagen ya guardada de un anuncio, y a qué filas asignarla.
    index("ad_attribution_org_source_idx").on(t.organizationId, t.sourceId),
  ]
);

/**
 * Cada intento de reportarle un desenlace a Meta. Las filas `skipped` no son
 * basura: son la respuesta a "¿por qué este lead no aparece en Meta?", que sin
 * ellas se contesta adivinando.
 */
export const conversionEvent = pgTable(
  "conversion_event",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    attributionId: text("attribution_id").references(() => adAttribution.id, {
      onDelete: "set null",
    }),
    /** Nombre del catálogo de Meta tal cual (`QualifiedLead`, `Purchase`). */
    eventName: text("event_name").notNull(),
    status: text("status", { enum: ["pending", "sent", "failed", "skipped"] })
      .notNull()
      .default("pending"),
    /** Motivo legible: por qué se omitió, o qué contestó Meta. */
    error: text("error"),
    /**
     * Acuse del envío. Es la única referencia que Meta pide para rastrear un
     * evento de su lado; sin persistirla, un `sent` no se puede reclamar.
     */
    fbTraceId: text("fb_trace_id"),
    sentAt: timestamp("sent_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    // El dedup ES este índice: la fila se inserta ANTES de hablar con Meta y
    // con ON CONFLICT DO NOTHING. Dos movimientos simultáneos del mismo lead
    // no pueden mandar dos compras.
    uniqueIndex("conversion_event_org_conv_name_uq").on(
      t.organizationId,
      t.conversationId,
      t.eventName
    ),
    index("conversion_event_org_created_idx").on(
      t.organizationId,
      t.createdAt
    ),
  ]
);

/**
 * 174 — Qué repaso semanal ya se mandó.
 *
 * La marca va ANTES del envío y la unicidad la impone la base: si el
 * contenedor se reinicia a mitad, o si corrieran dos réplicas, la segunda
 * choca con el índice y no duplica. Es el mismo criterio de la 142 — lo que
 * hace fiable al barrido no es el proceso, es la marca.
 *
 * `periodo` es la semana ISO («2026-W52»): un repaso por semana y por tipo.
 */
export const repasoEnviado = pgTable(
  "repaso_enviado",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** `citas` o `inversion`. */
    kind: text("kind", { enum: ["citas", "inversion"] }).notNull(),
    periodo: text("periodo").notNull(),
    sentAt: timestamp("sent_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("repaso_enviado_uq").on(t.organizationId, t.kind, t.periodo),
  ]
);

/**
 * 174 — Cuánto se invirtió en pauta y en qué periodo.
 *
 * La spec 019 dejó el gasto fuera de Resultados a propósito: pedía la API de
 * Marketing de Meta y el producto no quería esa dependencia. Esto lo trae a
 * mano, sin terceros. Cuando exista el conector, reemplaza la carga manual
 * sin cambiar el tablero.
 *
 * Por PERIODO y no por campaña: la pregunta que el dueño quiere responder es
 * «invertí X este mes, gané Y». Por campaña multiplica el trabajo de quien
 * pauta, y el retorno por anuncio se puede agregar después — la atribución
 * por anuncio ya existe.
 */
export const adSpend = pgTable(
  "ad_spend",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Día del negocio, YYYY-MM-DD. Inclusivo. */
    startDay: text("start_day").notNull(),
    /** Inclusivo. NULL = la pauta sigue corriendo. */
    endDay: text("end_day"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    /** Qué campaña o para qué, en las palabras de quien lo cargó. */
    note: text("note"),
    /**
     * Quién lo cargó. Sale de la sesión, nadie lo elige. Sin referencia dura
     * a `user`: borrar a una persona no puede borrar la historia del gasto.
     */
    loadedByUserId: text("loaded_by_user_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("ad_spend_org_idx").on(t.organizationId, t.startDay)]
);

/** Conexión del negocio con su dataset de Meta (token cifrado en reposo). */
export const capiSettings = pgTable(
  "capi_settings",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    datasetId: text("dataset_id").notNull(),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * Qué etapa significa "lead calificado" PARA ESTE NEGOCIO. Las etapas
     * sembradas de Vocero no incluyen ninguna con ese nombre y cada quien
     * renombra las suyas, así que se elige en vez de adivinarse. NULL = ese
     * evento no se emite. `set null` a propósito: borrar la etapa apaga el
     * evento, no rompe la configuración.
     */
    qualifiedStageId: text("qualified_stage_id").references(
      () => pipelineStage.id,
      { onDelete: "set null" }
    ),
    status: text("status", { enum: ["connected", "error"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("capi_settings_org_uq").on(t.organizationId)]
);

/* ============================================================
 * Proveedor de IA (Ajustes → IA)
 * ============================================================ */

/**
 * Credencial del proveedor de IA de la organización (puerto de `ai_credentials`
 * de Vocero Cloud, issue #85). Una fila por organización: proveedor (su
 * `base_url` OpenAI-compatible), modelo y token cifrado con los mismos helpers
 * que el de WhatsApp; hacia fuera solo `token_last4`.
 *
 * `status` lo escribe el adaptador según lo que respondió QUIEN COBRA: 401 →
 * `paused_invalid_token`, 402 → `paused_no_credit`. Un 429 o un 500 no pausan
 * (ver `server/ai/credentials.ts`). Guardar un token nuevo vuelve a `active`.
 *
 * Sin fila, el adaptador cae a las variables `OPENROUTER_*` del entorno
 * (respaldo para instalaciones automatizadas); con fila, la fila manda.
 */
export const aiCredentials = pgTable(
  "ai_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Preset de la UI; `base_url` es lo que de verdad identifica al proveedor. */
    provider: text("provider", { enum: ["openrouter", "openai_compatible"] })
      .notNull()
      .default("openrouter"),
    baseUrl: text("base_url").notNull(),
    model: text("model").notNull(),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /** Lo ÚNICO del token que puede salir hacia el cliente. */
    tokenLast4: text("token_last4").notNull(),
    status: text("status", {
      enum: ["active", "paused_invalid_token", "paused_no_credit"],
    })
      .notNull()
      .default("active"),
    statusReason: text("status_reason"),
    statusChangedAt: timestamp("status_changed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ai_credentials_org_uq").on(t.organizationId)]
);

/**
 * 122 — Cuántos tokens gastó cada organización.
 *
 * El proveedor manda el consumo en cada respuesta y hasta hoy se descartaba.
 * No hace falta preguntarle nada a nadie: se guarda lo que ya llega.
 *
 * Una fila por INTENTO, no por turno. Un turno que falla el formato gasta
 * hasta tres llamadas, y sin esa distinción el gasto real queda invisible
 * justo donde más duele: lo que se paga por respuestas que se tiraron.
 *
 * Se guardan TOKENS y no plata a propósito. Los precios por modelo cambian
 * seguido; una tabla de precios desactualizada miente con dos decimales, y
 * eso es peor que no tenerla.
 */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Qué pidió el gasto: el agente de un turno, o el juez del Laboratorio. */
    proposito: text("proposito", { enum: ["agente", "juez"] }).notNull(),
    /**
     * Cómo terminó ese intento. `ok` es el que sirvió; el resto es gasto que
     * no produjo una respuesta utilizable.
     */
    resultado: text("resultado", {
      enum: ["ok", "sin_json", "no_cumple_esquema", "error"],
    }).notNull(),
    model: text("model").notNull(),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    totalTokens: integer("total_tokens").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    // El tablero pregunta siempre «cuánto gastó esta organización este mes».
    index("ai_usage_org_fecha_idx").on(t.organizationId, t.createdAt),
  ]
);

/* ============================================================
 * 127 — Cuestionario de puesta en marcha (capa de plataforma)
 * ============================================================ */

/**
 * Lo que un cliente contesta ANTES de ser cliente.
 *
 * **Esta tabla NO lleva `organization_id`, y es deliberado.** El registro
 * existe antes que la organización: cuando alguien completa el cuestionario
 * todavía no hay organización a la que pertenecer, y el alta es un paso
 * manual posterior del operador. No es una tabla de dominio sino de la capa de
 * plataforma (constitución, Principio VIII), igual que `organization` misma, y
 * por eso tampoco pasa por `scoped()`: no hay tenant que exigir.
 *
 * Si alguien agrega aquí un `organization_id` «por consistencia», rompe el
 * caso que justifica la tabla.
 *
 * Y el formulario **jamás crea la organización**: el Principio VIII prohíbe el
 * registro público y el autoservicio. Recoge respuestas; el alta la hace una
 * persona. Ver `specs/127-formulario-de-onboarding/spec.md`.
 */
export const cuestionarioRespuesta = pgTable(
  "cuestionario_respuesta",
  {
    id: text("id").primaryKey(),
    /**
     * Lo que viaja en la URL (`/?k=…`) y hace de credencial: quien la tiene
     * puede seguir completando. Va en la URL y no en una cookie para que el
     * cliente pueda copiarla y continuar desde otro dispositivo.
     */
    llave: text("llave").notNull(),
    /** El primer campo del formulario. Es lo que agrupa la planilla después. */
    cliente: text("cliente").notNull(),
    /**
     * 130 — Qué juego de preguntas ve este cuestionario. Se fija al crearlo y
     * NO cambia después: si cambiara, a alguien que está completando se le
     * moverían las preguntas debajo.
     */
    variante: text("variante").notNull().default("general"),
    /** Quién lo está completando, para poder volver a preguntarle. */
    contacto: text("contacto"),
    correo: text("correo"),
    /** Dónde quedó, para no hacerle empezar de nuevo. */
    seccionActual: integer("seccion_actual").notNull().default(0),
    /**
     * `jsonb` y no una columna por pregunta: el cuestionario es CONTENIDO, no
     * esquema. Con columnas, cada cambio de redacción —y va a cambiar con cada
     * cliente— sería una migración. Lo que el esquema promete es «hay
     * respuestas de este cliente», no qué se le preguntó.
     */
    respuestas: jsonb("respuestas").notNull().default({}),
    /** `null` mientras está a medias. */
    enviadoAt: timestamp("enviado_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    // Se busca SIEMPRE por la llave: es la única puerta de entrada.
    uniqueIndex("cuestionario_respuesta_llave_idx").on(t.llave),
    // Y el operador lista por cliente.
    index("cuestionario_respuesta_cliente_idx").on(t.cliente, t.createdAt),
  ]
);

/* ============================================================
 * 021 — Despacho al cerebro
 * ============================================================ */

/**
 * El outbox del despachador (spec 021): los turnos que el CRM le empuja a un
 * cerebro externo. El mensaje ya está en `message` antes de que exista una
 * fila aquí: bandeja primero, cerebro después.
 *
 * Misma tabla, columnas y estados que `dispatch` de Vocero Cloud, sin lo que
 * allá es de la plataforma (`brain_generation`, `expires_at`, `brain_kind`,
 * `responded_message_id`).
 */
export const dispatch = pgTable(
  "dispatch",
  {
    /** Es el `dispatchId` que viaja al cerebro: la clave de idempotencia. */
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    status: text("status", {
      enum: [
        "pendiente",
        "en_vuelo",
        "entregado",
        "caducado_a_humano",
        "descartado",
      ],
    })
      .notNull()
      .default("pendiente"),
    /** Sube al tomar la fila: distingue a dos dueños de un mismo lease. */
    attempts: integer("attempts").notNull().default(0),
    /**
     * La ventana de agrupado: cada mensaje nuevo de la conversación la empuja
     * hacia adelante. El worker solo toma filas cuyo `not_before` ya venció,
     * así que una ráfaga se junta sola.
     */
    notBefore: timestamp("not_before").notNull().defaultNow(),
    firstMessageAt: timestamp("first_message_at").notNull(),
    lastMessageAt: timestamp("last_message_at").notNull(),
    leasedUntil: timestamp("leased_until"),
    /**
     * 025 — Los entrantes que este despacho le DEBE al cerebro: los que lo
     * encolaron o lo extendieron.
     *
     * La ráfaga se delimita por el último saliente, y eso confunde «sin
     * responder» con «sin entregar»: lo que el cliente escribe mientras el
     * cerebro piensa queda DETRÁS de su respuesta. Con los ids anotados, ese
     * mensaje viaja aunque ya haya una respuesta después de él. Nulo en filas
     * anteriores a esta columna, que se comportan como antes.
     */
    messageIds: jsonb("message_ids").$type<string[]>(),
    /** Motivo del último fallo. Nunca el cuerpo firmado ni la llave. */
    lastError: text("last_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    /**
     * La pieza central de esta tabla: como máximo UN despacho vivo por
     * conversación. De aquí salen el agrupado de ráfagas y el orden, y
     * sobreviven a que alguien reescriba el worker, porque la garantía la da
     * Postgres y no la lógica.
     */
    uniqueIndex("dispatch_conversation_vivo_uq")
      .on(t.conversationId)
      .where(sql`${t.status} in ('pendiente', 'en_vuelo')`),
    /**
     * La tarjeta «Quién responde» pregunta por el último entregado y el último
     * fallido. Con `updated_at` en el índice esa pregunta cuesta lo mismo con
     * cien filas que con un millón; sin él, cada refresco ordenaba todo el
     * histórico. (En Vocero Cloud es `dispatch_org_status_idx`, sin la tercera
     * columna: este es su superconjunto.)
     */
    index("dispatch_org_status_updated_idx").on(
      t.organizationId,
      t.status,
      t.updatedAt
    ),
    // La consulta del worker: pendientes cuya ventana ya venció.
    index("dispatch_status_notbefore_idx").on(t.status, t.notBefore),
  ]
);

/* ============================================================
 * 106 — Enlaces de primer acceso y recuperación de contraseña
 * ============================================================ */

/**
 * Un enlace de un solo uso para que una persona FIJE su contraseña.
 *
 * Se guarda el HASH del token, nunca el token: quien lea la base no puede usar
 * los enlaces. El token en claro existe solo durante la llamada que lo genera,
 * viaja en la URL que el operador entrega, y se olvida.
 *
 * Cubre el alta (`motivo: "alta"`) y el «olvidé mi contraseña»
 * (`motivo: "recuperacion"`) con la misma pieza, sin dependencias externas:
 * por eso la constitución pudo descartar el correo transaccional sin dejar al
 * cliente sin salida.
 */
export const accessLink = pgTable(
  "access_link",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** SHA-256 del token en base64url. Indexado: es por donde se busca. */
    tokenHash: text("token_hash").notNull(),
    motivo: text("motivo", { enum: ["alta", "recuperacion"] }).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    /** Null mientras no se haya usado. Un enlace usado no vuelve a valer. */
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("access_link_token_uq").on(t.tokenHash),
    /**
     * Un enlace vivo por persona y motivo: generar uno nuevo invalida el
     * anterior. Sin esto, un enlace que el operador creyó reemplazado seguiría
     * abriendo la cuenta.
     */
    index("access_link_user_motivo_idx").on(t.userId, t.motivo),
  ]
);

/* ============================================================
 * 109 — Histórico de pagos de la plataforma
 * ============================================================ */

/**
 * Cada cobro que el operador registra, como hecho propio.
 *
 * `organization.paid_through` es un ESTADO —hasta cuándo está al día— y se
 * sobrescribe. Esto es su historia: cuándo se cobró, qué periodo cubrió,
 * cuánto y quién lo anotó. Sin esta tabla, marcar un pago borraba el anterior
 * y no había extracto que mandarle a nadie.
 *
 * El importe en CENTAVOS ENTEROS, como todo el dinero de este repo
 * (`src/lib/money.ts`): sumar pesos en coma flotante da totales que el dueño
 * no puede cuadrar contra sus propias tarjetas.
 */
export const payment = pgTable(
  "payment",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Cuándo entró el dinero. Puede no ser hoy: se registra lo que pasó. */
    cobradoEn: timestamp("cobrado_en").notNull(),
    /** Periodo que cubre este pago. */
    cubreDesde: timestamp("cubre_desde").notNull(),
    cubreHasta: timestamp("cubre_hasta").notNull(),
    /** Centavos enteros. Nunca un decimal. */
    importeCentavos: integer("importe_centavos").notNull(),
    /** ISO-4217, del catálogo de `lib/money.ts`. */
    moneda: text("moneda").notNull(),
    /** «transferencia», «Mercado Pago», «efectivo»… Lo que el operador quiera. */
    nota: text("nota"),
    /** Correo del superadmin que lo anotó: un extracto sin autor no se audita. */
    registradoPor: text("registrado_por").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    // El extracto de un cliente, del más reciente al más viejo.
    index("payment_org_cobrado_idx").on(t.organizationId, t.cobradoEn),
  ]
);

/* ============================================================
 * 136 — Bitácora del equipo
 * ============================================================ */

/**
 * Quién hizo qué sobre quién, dentro de una organización.
 *
 * La constitución prohíbe el correo transaccional, así que no hay forma de
 * AVISARLE a nadie que lo quitaron del equipo o que le generaron un enlace. Sin
 * aviso, la transparencia es la única defensa: esto se muestra en Ajustes →
 * Equipo, para que el cliente vea el movimiento aunque nadie se lo notifique.
 *
 * Reemplaza al `registrar()` del panel de superadmin, que era un `console.info`
 * sin tabla: el único registro de quién generó qué enlace vivía en los logs del
 * contenedor, que rotan y que el cliente no puede consultar.
 *
 * `actorId` es null cuando actuó un superadmin de la plataforma: no es miembro
 * de la organización, y su correo queda en `actorEtiqueta`.
 */
export const teamAudit = pgTable(
  "team_audit",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Quién actuó. Null ⇒ superadmin de plataforma. */
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    /** Nombre o correo del actor AL MOMENTO del hecho; sobrevive a su baja. */
    actorEtiqueta: text("actor_etiqueta").notNull(),
    accion: text("accion", {
      enum: ["alta", "agregado", "baja", "rol", "enlace"],
    }).notNull(),
    /** Sobre quién. Null si la persona fue borrada después. */
    objetivoId: text("objetivo_id").references(() => user.id, {
      onDelete: "set null",
    }),
    /** Correo del objetivo al momento del hecho; sobrevive a su baja. */
    objetivoEtiqueta: text("objetivo_etiqueta").notNull(),
    /** Contexto legible: el rol anterior y el nuevo, por ejemplo. */
    detalle: text("detalle"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    // La bitácora de un cliente, del movimiento más reciente al más viejo.
    index("team_audit_org_fecha_idx").on(t.organizationId, t.createdAt),
  ]
);

/* ============================================================
 * 167 — La lista de precios semanal (solo con LISTA_PRECIOS=on)
 * ============================================================ */

/**
 * Cada carga de la lista de precios: el Excel que subieron (sus bytes viven
 * en `MEDIA_DIR/{organizationId}/{id}`), los parámetros con los que se calculó
 * el guaraní y EL TEXTO EXACTO que leyó el agente desde ese momento.
 *
 * No se borra nunca: es la respuesta a «¿qué precio dio Blu el miércoles
 * pasado?». Un «recálculo» (cambio de cotización o gastos sin Excel nuevo) es
 * también una carga, con `origenId` apuntando a la carga del Excel que usó.
 */
export const listaPreciosCarga = pgTable(
  "lista_precios_carga",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    tipo: text("tipo", { enum: ["excel", "recalculo"] }).notNull(),
    /** La carga de Excel de la que salen los modelos (ella misma, si es de tipo excel). */
    origenId: text("origen_id"),
    fileName: text("file_name"),
    fileSize: integer("file_size"),
    /** Ruta relativa dentro de MEDIA_DIR; null en un recálculo. */
    storagePath: text("storage_path"),
    /** Fecha (YYYY-MM-DD) desde la que rige, tal como se le dice al agente. */
    vigenteDesde: text("vigente_desde").notNull(),
    /** Guaraníes por dólar, el interno que fija la administración. */
    cotizacion: integer("cotizacion").notNull(),
    gastosUsd: integer("gastos_usd").notNull(),
    /** Los modelos leídos del Excel, ya agrupados por familia. */
    modelos: jsonb("modelos").notNull(),
    /** Los que estaban la semana anterior y esta no: el agente los da por agotados. */
    agotados: jsonb("agotados").notNull(),
    /** Altas, bajas y cambios respecto de la lista anterior, para el historial. */
    resumen: jsonb("resumen").notNull(),
    /** Los bloques de conocimiento generados, exactamente como los leyó el agente. */
    bloques: jsonb("bloques").notNull(),
    cargadoPorId: text("cargado_por_id").references(() => user.id, { onDelete: "set null" }),
    /** Nombre o correo de quien cargó, al momento; sobrevive a su baja. */
    cargadoPorEtiqueta: text("cargado_por_etiqueta").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("lista_precios_carga_org_fecha_idx").on(t.organizationId, t.createdAt)]
);
