/**
 * 161 — Cuánto cuesta lo que ya medimos.
 *
 * `ai_usage` guarda tokens desde la 122, y la bitácora dejó escrito por qué NO
 * guarda plata:
 *
 * > «Se guardan TOKENS y no plata a propósito. Los precios por modelo cambian
 * > seguido; una tabla de precios desactualizada miente con dos decimales, y
 * > eso es peor que no tenerla.»
 *
 * Sigue siendo cierto, y por eso acá tampoco hay una tabla escrita a mano: los
 * precios se le **preguntan al proveedor**, que es quien los fija. OpenRouter
 * los publica en `/v1/models`, sin llave y sin costo.
 *
 * El 30-nov-2026 el dueño preguntó por qué su panel decía «13.747.063 tokens»
 * cuando lo que necesitaba saber era que ese cliente le costaba $350 al mes.
 * Tenía razón: los tokens no son una unidad en la que nadie pueda decidir.
 *
 * **Degradación.** Si el proveedor no contesta, esto devuelve `null` y la
 * pantalla vuelve a mostrar tokens, diciendo que no pudo poner precio. Un
 * panel sin el número es molesto; un número inventado es una mentira con dos
 * decimales, que es justo lo que la bitácora pedía evitar.
 */

import { OPENROUTER_BASE_URL, apiRoot } from "@/lib/ai/presets";

/** Dólares por millón de tokens. */
export type PrecioDeModelo = {
  entrada: number;
  salida: number;
};

export type TablaDePrecios = Map<string, PrecioDeModelo>;

/**
 * Cuánto se guarda la tabla antes de volver a preguntar.
 *
 * Seis horas: los precios no cambian en el día, y preguntar en cada pintada
 * del panel sería castigar al proveedor por dibujar una columna.
 */
export const VIGENCIA_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;

let cache: { tabla: TablaDePrecios; hasta: number } | null = null;

/** Solo para las pruebas: deja la próxima consulta sin memoria. */
export function olvidarPrecios(): void {
  cache = null;
}

/**
 * PURA — qué precio sale de la respuesta del proveedor.
 *
 * Viene por token y en texto («0.000003»); el panel piensa en millones, que
 * es como lo publica todo el mundo. Un modelo sin precio legible se omite en
 * vez de contarse como gratis: un cero acá sería un cliente que «no gasta».
 */
export function tablaDesdeModelos(crudo: unknown): TablaDePrecios {
  const tabla: TablaDePrecios = new Map();
  const data = (crudo as { data?: unknown })?.data;
  if (!Array.isArray(data)) return tabla;
  for (const m of data) {
    const id = (m as { id?: unknown })?.id;
    const p = (m as { pricing?: Record<string, unknown> })?.pricing;
    if (typeof id !== "string" || !p) continue;
    const entrada = porMillon(p.prompt);
    const salida = porMillon(p.completion);
    if (entrada === null || salida === null) continue;
    tabla.set(id, { entrada, salida });
  }
  return tabla;
}

function porMillon(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n * 1_000_000 : null;
}

/**
 * PURA — el costo de un intento, en dólares.
 *
 * Es un TECHO, no el importe exacto, y conviene que se sepa: lo que el
 * proveedor cobra por un token leído de su caché es una fracción, y `ai_usage`
 * no distingue cuáles fueron cacheados. Un techo sirve para decidir; un
 * número exacto de mentira, no.
 */
export function costoDeIntento(
  precio: PrecioDeModelo | undefined,
  tokens: { promptTokens: number; completionTokens: number }
): number | null {
  if (!precio) return null;
  return (
    (tokens.promptTokens * precio.entrada +
      tokens.completionTokens * precio.salida) /
    1_000_000
  );
}

/**
 * La tabla del proveedor. `null` si no se pudo traer: el que llama decide qué
 * mostrar, y lo que nunca hace es inventar un precio.
 *
 * Jamás lanza.
 */
export async function preciosDelProveedor(opts?: {
  baseUrl?: string;
  ahora?: number;
  fetchImpl?: typeof fetch;
}): Promise<TablaDePrecios | null> {
  const ahora = opts?.ahora ?? Date.now();
  if (cache && cache.hasta > ahora) return cache.tabla;

  const base = opts?.baseUrl ?? OPENROUTER_BASE_URL;
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), TIMEOUT_MS);
  try {
    const res = await (opts?.fetchImpl ?? fetch)(`${apiRoot(base)}/models`, {
      signal: control.signal,
    });
    if (!res.ok) return null;
    const tabla = tablaDesdeModelos(await res.json());
    if (tabla.size === 0) return null;
    cache = { tabla, hasta: ahora + VIGENCIA_MS };
    return tabla;
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}
