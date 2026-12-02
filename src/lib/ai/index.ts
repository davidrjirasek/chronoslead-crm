import type { z } from "zod";
import {
  apiRoot,
  chatCompletionsUrl,
  OPENROUTER_BASE_URL,
} from "@/lib/ai/presets";
import {
  resolveAiProvider,
  type AiProvider,
  type EstadoIa,
} from "@/lib/ai/provider";
import { marcarEstadoPorRespuesta } from "@/server/ai/credentials";
import {
  anotarConsumo,
  normalizarConsumo,
  type Consumo,
  type ResultadoDeConsumo,
} from "@/server/ai/consumo";

/**
 * Adaptador LLM OpenRouter-compatible — ÚNICA frontera con el proveedor de IA
 * (Constitución II). Regla operativa: la salida del modelo es impredecible;
 * todo consumo pasa por extracción robusta + Zod + reintentos, y un hipo del
 * proveedor jamás propaga excepción (resultado `error` tipado).
 *
 * Con quién habla lo decide `lib/ai/provider.ts`: la fila de Ajustes → IA de
 * la organización, y si no hay, las variables `OPENROUTER_*` del entorno.
 */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatJsonResult<T> =
  | { ok: true; data: T; raw: string }
  | {
      ok: false;
      error: "not_configured" | "provider_error" | "invalid_output";
      detail: string;
      /** 115 — Lo último que contestó el proveedor, para poder rescatarlo. */
      raw?: string;
    };

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

/** El proveedor contestó con un código HTTP de error. */
export class ProviderHttpError extends Error {
  constructor(
    readonly status: number,
    body: string
  ) {
    super(`proveedor respondió ${status}: ${truncate(body)}`);
    this.name = "ProviderHttpError";
  }
}

export async function chatJson<T>(
  schema: z.ZodType<T>,
  messages: ChatMessage[],
  opts?: {
    model?: string;
    judge?: boolean;
    timeoutMs?: number;
    /**
     * De quién es la configuración con la que se paga esta llamada. Sin ella
     * solo cuenta el entorno: no hay fila que consultar ni que pausar.
     */
    organizationId?: string;
  }
): Promise<ChatJsonResult<T>> {
  const resolved = await resolveAiProvider(opts?.organizationId);
  if (!resolved.ok) {
    return {
      ok: false,
      error: "not_configured",
      detail: detalleNoConfigurado(resolved.estado),
    };
  }
  const provider = resolved.provider;
  const model =
    opts?.model ?? (opts?.judge ? provider.judgeModel : provider.model);
  if (!model?.trim()) {
    return {
      ok: false,
      error: "not_configured",
      detail: "Sin modelo configurado (Ajustes → IA u OPENROUTER_MODEL)",
    };
  }

  let lastDetail = "";

  let lastRaw: string | undefined;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const attemptMessages: ChatMessage[] =
      attempt === 1
        ? messages
        : [
            ...messages,
            {
              role: "system",
              content:
                "STRICT: tu respuesta anterior no fue JSON válido según el esquema. Responde ÚNICAMENTE el objeto JSON, sin explicaciones ni markdown.",
            },
          ];
    try {
      const respuesta = await callProvider(
        provider,
        model,
        attemptMessages,
        opts?.timeoutMs
      );
      const raw = respuesta.content;

      /**
       * 122 — Se anota ESTE intento, haya servido o no. Un turno que falla el
       * formato gasta hasta tres llamadas, y ese gasto se paga igual.
       */
      const anotar = (resultado: ResultadoDeConsumo) =>
        void anotarConsumo({
          organizationId: opts?.organizationId,
          proposito: opts?.judge ? "juez" : "agente",
          resultado,
          model,
          consumo: respuesta.consumo,
        });

      const extracted = extractJson(raw);
      lastRaw = raw;
      if (extracted === null) {
        anotar("sin_json");
        lastDetail = `sin JSON extraíble (raw=${truncate(raw)})`;
        continue;
      }
      const parsed = schema.safeParse(extracted);
      if (!parsed.success) {
        anotar("no_cumple_esquema");
        lastDetail = `no cumple el esquema: ${parsed.error.issues
          .map((i) => i.path.join(".") + " " + i.message)
          .join("; ")} (raw=${truncate(raw)})`;
        continue;
      }
      anotar("ok");
      return { ok: true, data: parsed.data, raw };
    } catch (err) {
      lastDetail = err instanceof Error ? err.message : String(err);
      /**
       * El estado de la credencial lo dicta QUIEN COBRA, no la UI.
       *
       * Si el proveedor dijo 401 o 402 sobre la llave guardada en Ajustes → IA,
       * la credencial queda pausada y se deja de intentar: reintentar una
       * llave que el proveedor rechaza solo gasta tiempo, y el turno ya está
       * perdido. Un 429 o un 500 NO pausan (ver `estadoSegunRespuesta`), así
       * que ahí sí se reintenta. La llave del entorno no tiene fila que
       * pausar: ahí se reintenta como siempre.
       */
      if (
        err instanceof ProviderHttpError &&
        provider.source === "org" &&
        opts?.organizationId
      ) {
        const pausada = await marcarEstadoPorRespuesta(
          opts.organizationId,
          err.status,
          lastDetail
        ).catch(() => false);
        if (pausada) break;
      }
      if (attempt < MAX_ATTEMPTS) {
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  return {
    ok: false,
    error: lastDetail.includes("esquema") || lastDetail.includes("JSON")
      ? "invalid_output"
      : "provider_error",
    detail: lastDetail,
    raw: lastRaw,
  };
}

function detalleNoConfigurado(estado: Exclude<EstadoIa, { activa: true }>): string {
  switch (estado.motivo) {
    case "sin_configurar":
      return "Sin proveedor de IA: configúralo en Ajustes → IA (u OPENROUTER_API_TOKEN en el entorno)";
    case "token_invalido":
      return `La llave de IA (…${estado.last4}) está pausada: el proveedor la rechazó`;
    case "sin_saldo":
      return `La llave de IA (…${estado.last4}) está pausada: la cuenta no tiene saldo`;
  }
}


/**
 * 159 — Caché del prompt: lo mismo, cobrado a una décima parte.
 *
 * **El problema.** En cada turno se le manda al modelo TODO otra vez: las
 * instrucciones del negocio, el conocimiento entero, las reglas. En Colegio
 * Cerritos eso son ~8.000 tokens por mensaje, y el 95% es idéntico palabra
 * por palabra al turno anterior. Se pagaba completo cada vez. El 30-nov-2026
 * el panel de OpenRouter daba **0,0% de aciertos de caché** sobre 17 millones
 * de tokens del mes: no estaba mal configurada, es que nunca se escribió.
 *
 * **Cómo funciona.** Se marca el primer mensaje de sistema con
 * `cache_control`. La primera llamada lo escribe en la caché; durante los 5
 * minutos siguientes, leerlo cuesta ~$0,30 por millón en vez de $3,00.
 *
 * **Por qué solo el PRIMER mensaje de sistema.** La caché acierta por
 * prefijo exacto. Todo lo que cambia de conversación en conversación —el
 * anuncio de origen, el mapa de huecos— viaja en mensajes aparte y DESPUÉS
 * del historial; si estuviera dentro del primero, el prefijo sería distinto
 * cada vez y no acertaría nunca.
 *
 * **Por qué solo con OpenRouter.** Es su extensión para los modelos de
 * Anthropic. Un proveedor compatible cualquiera podría rechazar el campo, y
 * un turno que revienta por intentar ahorrar sale carísimo.
 */
const MIN_CACHE_CHARS = 4_000;

type MensajeDeApi =
  | ChatMessage
  | {
      role: ChatMessage["role"];
      content: {
        type: "text";
        text: string;
        cache_control?: { type: "ephemeral" };
      }[];
    };

/** PURA — decide y arma. Devuelve los mensajes tal cual si no corresponde. */
export function conCacheDePrompt(
  messages: ChatMessage[],
  baseUrl: string
): MensajeDeApi[] {
  if (apiRoot(baseUrl) !== apiRoot(OPENROUTER_BASE_URL)) return messages;
  const i = messages.findIndex((m) => m.role === "system");
  // Por debajo del mínimo de Anthropic la caché no aplica, y marcarlo solo
  // agrega ruido al pedido.
  if (i === -1 || (messages[i]?.content.length ?? 0) < MIN_CACHE_CHARS) {
    return messages;
  }
  return messages.map((m, n) =>
    n === i
      ? {
          role: m.role,
          content: [
            {
              type: "text" as const,
              text: m.content,
              cache_control: { type: "ephemeral" as const },
            },
          ],
        }
      : m
  );
}


/**
 * 160 — Cuánto puede responder el modelo en un turno.
 *
 * Sin este número, el proveedor asume el máximo del modelo —64.000 tokens en
 * Sonnet 4.5— y **reserva saldo para eso**: casi un dólar por mensaje, aunque
 * la respuesta real sean doscientos tokens y cueste dos centavos.
 *
 * Lo que eso provoca no es gastar de más —se paga lo que se usa— sino que los
 * turnos empiecen a fallar mucho ANTES de que se acabe la plata. Pasó el
 * 30-nov-2026 a las 16:13 en Colegio Cerritos: «You requested up to 64000
 * tokens, but can only afford 63712». Faltaban 288 tokens de margen, cuatro
 * milésimas de dólar, y el 402 pausó al agente. Quedó mudo con saldo en la
 * cuenta hasta que una persona apretó «Probar conexión».
 *
 * 4.000 es holgado a propósito: el agente contesta un JSON de unos cientos de
 * tokens y el juez del Laboratorio algo más. Cortar una respuesta a la mitad
 * la deja sin JSON válido, y eso cuesta un reintento entero — bastante más
 * que la reserva que ahorraríamos apretando este número.
 */
export const MAX_TOKENS_DE_RESPUESTA = 4_000;


/**
 * 163 — Pedirle el formato con la API, no con palabras.
 *
 * Hasta acá el formato se pedía en el prompt —«respondes ÚNICAMENTE un objeto
 * JSON»— y la red era el reintento: hasta tres llamadas por turno, todas
 * pagadas. Con Sonnet alcanzaba; el 2-dic-2026, con GLM 5.3 Flash encendido en
 * ocho clientes, el panel midió **31% de intentos tirados en Castell** contra
 * el 10% de antes, y el motivo guardado era el mismo en todos: `sin_json`.
 * El modelo contestaba en prosa.
 *
 * No era un problema de calidad del modelo sino de cómo se le pedía. La API
 * tiene un modo que lo obliga: con `response_format: json_object` el proveedor
 * no deja salir otra cosa. Los tres modelos en uso lo soportan.
 *
 * **Por qué `json_object` y no un esquema completo.** El esquema estricto
 * atacaría también los fallos de FORMA —una acción que no existe—, pero esos
 * eran casi cero en la medición, y convertir el esquema de Zod a JSON Schema
 * pide una dependencia nueva. Se arregla lo que duele y se deja escrito lo
 * otro.
 *
 * **Por qué solo con OpenRouter.** Un proveedor compatible cualquiera podría
 * rechazar el campo, y un turno que revienta por intentar ahorrar un reintento
 * sale mucho más caro que el reintento.
 */
export function formatoJson(
  baseUrl: string
): { type: "json_object" } | undefined {
  return apiRoot(baseUrl) === apiRoot(OPENROUTER_BASE_URL)
    ? { type: "json_object" }
    : undefined;
}

async function callProvider(
  provider: AiProvider,
  model: string,
  messages: ChatMessage[],
  timeoutMs = 60_000
): Promise<{ content: string; consumo: Consumo | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(chatCompletionsUrl(provider.baseUrl), {
      method: "POST",
      headers: {
        // El token jamás se loguea; solo viaja en este header.
        Authorization: `Bearer ${provider.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: conCacheDePrompt(messages, provider.baseUrl),
        max_tokens: MAX_TOKENS_DE_RESPUESTA,
        response_format: formatoJson(provider.baseUrl),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new ProviderHttpError(res.status, text);
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      /** 122 — Lo manda el proveedor en cada respuesta; antes se descartaba. */
      usage?: unknown;
    };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.length === 0) {
      throw new Error("respuesta del proveedor sin contenido");
    }
    return { content, consumo: normalizarConsumo(json.usage) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extracción robusta de JSON de una respuesta de modelo:
 * 1) bloque ```json ... ``` (o ``` ... ```), 2) el texto completo,
 * 3) del primer `{` al último `}`.
 */
export function extractJson(raw: string): unknown | null {
  const candidates: string[] = [];
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidates.push(fence[1].trim());
  candidates.push(raw.trim());
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first !== -1 && last > first) {
    candidates.push(raw.slice(first, last + 1));
  }
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      // siguiente candidato
    }
  }
  return null;
}

function truncate(s: string, n = 300): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
