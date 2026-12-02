import { describe, expect, it } from "vitest";
import {
  conCacheDePrompt,
  formatoJson,
  MAX_TOKENS_DE_RESPUESTA,
} from "@/lib/ai";
import { OPENROUTER_BASE_URL } from "@/lib/ai/presets";

/**
 * 159 — La caché del prompt.
 *
 * El 30-nov-2026 el panel de OpenRouter daba **0,0% de aciertos** sobre 17
 * millones de tokens del mes. No estaba mal configurada: nunca se escribió.
 * En cada turno se le mandaba al modelo el conocimiento entero otra vez, y se
 * pagaba completo —$3 por millón en vez de $0,30 de una lectura cacheada—.
 *
 * Lo que se prueba acá no es que ahorre, que eso lo dice el panel del
 * proveedor. Es que se marque SOLO lo que de verdad se repite igual: marcar
 * de más no ahorra nada y puede romper un turno.
 */

const LARGO = "x".repeat(5_000);
const sistema = (content: string) => ({ role: "system" as const, content });

describe("a quién se le pone la marca", () => {
  it("al primer mensaje de sistema, cuando es largo y el proveedor es OpenRouter", () => {
    const out = conCacheDePrompt([sistema(LARGO)], OPENROUTER_BASE_URL);
    const primero = out[0] as { content: { cache_control?: unknown }[] };
    expect(Array.isArray(primero.content)).toBe(true);
    expect(primero.content[0]?.cache_control).toEqual({ type: "ephemeral" });
  });

  it("SOLO al primero: los de después cambian en cada turno", () => {
    // El anuncio y el mapa de huecos viajan como mensajes de sistema al final.
    // Marcarlos sería pagar la escritura de algo que nunca se repite igual.
    const out = conCacheDePrompt(
      [sistema(LARGO), { role: "user", content: "hola" }, sistema("mapa de huecos")],
      OPENROUTER_BASE_URL
    );
    expect(Array.isArray((out[0] as { content: unknown }).content)).toBe(true);
    expect(typeof (out[2] as { content: unknown }).content).toBe("string");
  });

  it("con otro proveedor no se toca nada: podría rechazar el campo", () => {
    const entrada = [sistema(LARGO)];
    expect(conCacheDePrompt(entrada, "https://api.groq.com/openai/v1")).toEqual(
      entrada
    );
  });

  it("un prompt corto tampoco: por debajo del mínimo la caché no aplica", () => {
    const entrada = [sistema("sos un asistente")];
    expect(conCacheDePrompt(entrada, OPENROUTER_BASE_URL)).toEqual(entrada);
  });

  it("sin mensaje de sistema no hay nada que cachear", () => {
    const entrada = [{ role: "user" as const, content: LARGO }];
    expect(conCacheDePrompt(entrada, OPENROUTER_BASE_URL)).toEqual(entrada);
  });
});

describe("lo que no puede cambiar", () => {
  it("el texto llega intacto: cachear no es reescribir", () => {
    const out = conCacheDePrompt([sistema(LARGO)], OPENROUTER_BASE_URL);
    const primero = out[0] as { content: { text: string }[] };
    expect(primero.content[0]?.text).toBe(LARGO);
  });

  it("ni el orden ni la cantidad de mensajes", () => {
    const entrada = [
      sistema(LARGO),
      { role: "user" as const, content: "uno" },
      { role: "assistant" as const, content: "dos" },
      { role: "user" as const, content: "tres" },
    ];
    const out = conCacheDePrompt(entrada, OPENROUTER_BASE_URL);
    expect(out.length).toBe(4);
    expect(out.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
  });
});

/**
 * 160 — El techo de la respuesta.
 *
 * Sin él, el proveedor reserva saldo por el máximo del modelo: 64.000 tokens
 * en Sonnet 4.5, casi un dólar por mensaje. El 30-nov-2026 eso pausó a Colegio
 * Cerritos con cincuenta dólares en la cuenta: «You requested up to 64000
 * tokens, but can only afford 63712». Faltaban cuatro milésimas de dólar.
 */
describe("el techo de la respuesta", () => {
  it("es holgado: cortar un JSON a la mitad cuesta un reintento entero", () => {
    expect(MAX_TOKENS_DE_RESPUESTA).toBeGreaterThanOrEqual(2_000);
  });

  it("y muy por debajo del máximo del modelo, que es lo que se reservaba", () => {
    expect(MAX_TOKENS_DE_RESPUESTA).toBeLessThan(64_000 / 4);
  });
});

/**
 * 163 — El formato, pedido por la API y no con palabras.
 *
 * El 2-dic-2026, con GLM 5.3 Flash en ocho clientes, el panel midió 31% de
 * intentos tirados en Castell contra 10% con Sonnet, todos por el mismo
 * motivo: el modelo contestaba en prosa. Cada uno costaba hasta tres llamadas.
 */
describe("obligar el formato", () => {
  it("con OpenRouter se pide JSON y punto", () => {
    expect(formatoJson(OPENROUTER_BASE_URL)).toEqual({ type: "json_object" });
  });

  it("con otro proveedor no se manda: podría rechazar el campo", () => {
    // Un turno que revienta por ahorrar un reintento sale más caro que el
    // reintento.
    expect(formatoJson("https://api.groq.com/openai/v1")).toBeUndefined();
  });

  it("la base con y sin /v1 es la misma: no se pierde por una barra", () => {
    expect(formatoJson("https://openrouter.ai/api/v1")).toEqual({
      type: "json_object",
    });
  });
});
