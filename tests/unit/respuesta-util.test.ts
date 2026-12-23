import { describe, expect, it } from "vitest";
import { esRespuestaUtil } from "@/server/ai/actions";

/**
 * 173 — Lo que no se manda.
 *
 * Caso real, Blulory, 23-dic-2026: el cliente preguntó «Precio» y el agente
 * contestó «...». El prompt usaba `"..."` como marcador del texto a escribir
 * y el modelo lo copió; nada miraba lo que salía. Quien pregunta un precio y
 * recibe tres puntos no vuelve a preguntar.
 */

describe("esRespuestaUtil", () => {
  it("rechaza los tres puntitos, que es el caso que lo pidió", () => {
    expect(esRespuestaUtil("...")).toBe(false);
    expect(esRespuestaUtil("…")).toBe(false);
    expect(esRespuestaUtil(" ... ")).toBe(false);
  });

  it("rechaza lo vacío y lo que no es texto", () => {
    expect(esRespuestaUtil("")).toBe(false);
    expect(esRespuestaUtil("   \n\t ")).toBe(false);
    expect(esRespuestaUtil(null)).toBe(false);
    expect(esRespuestaUtil(undefined)).toBe(false);
  });

  it("rechaza cualquier amasijo de signos", () => {
    expect(esRespuestaUtil("-")).toBe(false);
    expect(esRespuestaUtil("¿?")).toBe(false);
    expect(esRespuestaUtil("**")).toBe(false);
    expect(esRespuestaUtil('""')).toBe(false);
  });

  it("acepta una respuesta de verdad, por corta que sea", () => {
    expect(esRespuestaUtil("Sí")).toBe(true);
    expect(esRespuestaUtil("Gs. 5.300.000")).toBe(true);
    expect(esRespuestaUtil("ok")).toBe(true);
  });

  it("un emoji SÍ contesta: «👍» no es un hueco", () => {
    // Importa no pasarse de celoso: bloquear un emoji dejaría muda una
    // respuesta legítima y la mandaría a atención humana sin motivo.
    expect(esRespuestaUtil("👍")).toBe(true);
    expect(esRespuestaUtil("🧡")).toBe(true);
  });

  it("no se come el texto normal con puntuación", () => {
    expect(esRespuestaUtil("¡Hola! ¿Qué modelo buscás?")).toBe(true);
  });
});
