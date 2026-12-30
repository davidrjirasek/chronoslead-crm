import { describe, expect, it } from "vitest";
import { filasPara } from "@/components/agent/agent-client";

/**
 * El alto del cuadro al editar una entrada del conocimiento.
 *
 * El caso que lo motiva es real: el 30-dic hubo que corregir la fecha de
 * inicio de Robótica dentro de un bloque de 4.215 caracteres de Colegio
 * Cerritos. Con un cuadro de tres filas eso se edita a ciegas, que es
 * exactamente la molestia que el botón de editar venía a quitar.
 */
describe("filasPara", () => {
  it("al bloque más largo del conocimiento le da alto de verdad", () => {
    const bloqueDeCerritos = "x".repeat(4215);
    expect(filasPara(bloqueDeCerritos)).toBeGreaterThan(20);
  });

  it("a una respuesta de una línea no le da media pantalla", () => {
    expect(filasPara("Sí, atendemos los sábados de 08:00 a 11:30.")).toBe(3);
  });

  it("a la respuesta que se cortó en producción le da espacio de sobra", () => {
    // La de «¿Tienen colonia de vacaciones?»: 253 caracteres que en la
    // columna del editor envuelven en cinco renglones. Con el supuesto de 90
    // por renglón abría en cuatro y escondía el final.
    const respuestaDeLaColonia = "z".repeat(253);
    expect(filasPara(respuestaDeLaColonia)).toBeGreaterThanOrEqual(5);
  });

  it("nunca baja de tres filas, ni con la entrada vacía", () => {
    expect(filasPara("")).toBe(3);
  });

  it("tiene techo: la entrada más larga no empuja la lista fuera de la vista", () => {
    expect(filasPara("y".repeat(80_000))).toBe(22);
  });

  it("cuenta los saltos de línea, no solo los caracteres", () => {
    const ochoLineasCortas = Array.from({ length: 8 }, () => "ok").join("\n");
    expect(filasPara(ochoLineasCortas)).toBe(9);
  });
});
