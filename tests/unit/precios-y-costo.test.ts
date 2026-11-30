import { describe, expect, it } from "vitest";
import {
  costoDeIntento,
  olvidarPrecios,
  preciosDelProveedor,
  tablaDesdeModelos,
} from "@/server/ai/precios";
import { costoMedio } from "@/server/platform/padron";

/**
 * 161 — Plata en vez de tokens.
 *
 * El 30-nov-2026 el dueño preguntó por qué su panel decía «13.747.063 tokens»
 * cuando lo que necesitaba saber era que ese cliente le costaba $350 al mes.
 *
 * La bitácora ya había decidido guardar TOKENS y no plata, con un argumento
 * que sigue en pie: «una tabla de precios desactualizada miente con dos
 * decimales, y eso es peor que no tenerla». Por eso los precios se le
 * preguntan al proveedor, y lo que se prueba acá es que cuando NO se puedan
 * traer, no se invente ninguno.
 */

const RESPUESTA = {
  data: [
    { id: "anthropic/claude-sonnet-4.5", pricing: { prompt: "0.000003", completion: "0.000015" } },
    { id: "anthropic/claude-haiku-4.5", pricing: { prompt: "0.000001", completion: "0.000005" } },
    { id: "raro/sin-precio", pricing: { prompt: "no-es-un-numero" } },
  ],
};

describe("leer los precios del proveedor", () => {
  it("los pasa de por token a por millón, que es como se publican", () => {
    const t = tablaDesdeModelos(RESPUESTA);
    expect(t.get("anthropic/claude-sonnet-4.5")).toEqual({ entrada: 3, salida: 15 });
  });

  it("un modelo sin precio legible se OMITE, no vale cero", () => {
    // Un cero acá sería un cliente que «no gasta»: el peor dato posible.
    const t = tablaDesdeModelos(RESPUESTA);
    expect(t.has("raro/sin-precio")).toBe(false);
  });

  it("una respuesta rota no rompe nada: tabla vacía", () => {
    expect(tablaDesdeModelos(null).size).toBe(0);
    expect(tablaDesdeModelos({ data: "qué" }).size).toBe(0);
  });
});

describe("el costo de un intento", () => {
  const sonnet = { entrada: 3, salida: 15 };

  it("cobra la salida cinco veces más cara, como el proveedor", () => {
    expect(
      costoDeIntento(sonnet, { promptTokens: 1_000_000, completionTokens: 0 })
    ).toBe(3);
    expect(
      costoDeIntento(sonnet, { promptTokens: 0, completionTokens: 1_000_000 })
    ).toBe(15);
  });

  it("un turno real de Cerritos: ~12.000 de entrada, ~300 de salida", () => {
    const c = costoDeIntento(sonnet, { promptTokens: 12_000, completionTokens: 300 });
    expect(c).toBeCloseTo(0.0405, 4);
  });

  it("sin precio devuelve null, NO cero", () => {
    expect(costoDeIntento(undefined, { promptTokens: 9_999, completionTokens: 1 })).toBeNull();
  });
});

describe("el costo medio por conversación", () => {
  it("divide", () => {
    expect(costoMedio(10, 40)).toBe(0.25);
  });

  it("sin conversaciones no hay media: null, no una división por cero", () => {
    expect(costoMedio(10, 0)).toBeNull();
  });

  it("sin costo tampoco", () => {
    expect(costoMedio(null, 40)).toBeNull();
  });
});

describe("cuando el proveedor no contesta", () => {
  it("devuelve null y NO inventa precios", async () => {
    olvidarPrecios();
    const r = await preciosDelProveedor({
      fetchImpl: (async () => {
        throw new Error("sin red");
      }) as unknown as typeof fetch,
    });
    expect(r).toBeNull();
  });

  it("un 500 tampoco se toma por una tabla vacía de precios cero", async () => {
    olvidarPrecios();
    const r = await preciosDelProveedor({
      fetchImpl: (async () =>
        new Response("", { status: 500 })) as unknown as typeof fetch,
    });
    expect(r).toBeNull();
  });

  it("y una tabla buena se guarda para no preguntar en cada pintada", async () => {
    olvidarPrecios();
    let llamadas = 0;
    const falso = (async () => {
      llamadas++;
      return new Response(JSON.stringify(RESPUESTA), { status: 200 });
    }) as unknown as typeof fetch;
    await preciosDelProveedor({ fetchImpl: falso });
    await preciosDelProveedor({ fetchImpl: falso });
    expect(llamadas).toBe(1);
  });
});
