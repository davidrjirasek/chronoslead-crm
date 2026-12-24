import { describe, expect, it } from "vitest";
import { lineaLimpia } from "@/server/ads/aviso-de-repaso";
import { lineaDeCitas, lineaDeInversion, semanaDe } from "@/server/ads/repaso";

/**
 * 174 — El repaso semanal.
 *
 * Pedido del dueño: que el sistema no dependa de que alguien se acuerde. Lo
 * que se cuida acá es que el recordatorio sea CREÍBLE: una sola vez por
 * semana, solo cuando de verdad falta algo, y con un texto que Meta acepte.
 * Un aviso que llega cuando no corresponde enseña a ignorarlos todos, y
 * entonces el día que importa tampoco se lee.
 */

describe("la semana del repaso", () => {
  it("dos días de la misma semana dan la misma marca", () => {
    const lunes = new Date("2026-12-21T10:00:00Z");
    const viernes = new Date("2026-12-25T23:00:00Z");
    expect(semanaDe(lunes)).toBe(semanaDe(viernes));
  });

  it("el lunes siguiente ya es otra semana: vuelve a avisar", () => {
    expect(semanaDe(new Date("2026-12-27T23:00:00Z"))).not.toBe(
      semanaDe(new Date("2026-12-28T00:00:00Z"))
    );
  });

  it("el cambio de año no rompe la cuenta", () => {
    // 31-dic-2026 es jueves: misma semana ISO que el 1-ene-2027.
    expect(semanaDe(new Date("2026-12-31T12:00:00Z"))).toBe(
      semanaDe(new Date("2027-01-01T12:00:00Z"))
    );
  });

  it("tiene la forma AAAA-Www", () => {
    expect(semanaDe(new Date("2026-12-23T12:00:00Z"))).toMatch(/^\d{4}-W\d{2}$/);
  });
});

describe("qué dice el aviso", () => {
  it("una cita se nombra en singular", () => {
    expect(lineaDeCitas(1)).toContain("1 entrevista ya pasó");
    expect(lineaDeCitas(24)).toContain("24 entrevistas ya pasaron");
  });

  it("el de inversión dice cuántas conversaciones y de qué mes", () => {
    const l = lineaDeInversion(37, "2026-12");
    expect(l).toContain("37 conversaciones");
    expect(l).toContain("2026-12");
  });

  it("singular también del lado de la pauta", () => {
    expect(lineaDeInversion(1, "2026-12")).toContain("1 conversación llegó");
  });
});

describe("lo que viaja a Meta", () => {
  it("nunca lleva saltos de línea ni tabulaciones", () => {
    // Un valor con salto de línea no da un aviso feo: da NINGÚN aviso.
    const sucio = "24 entrevistas\nya pasaron\ty siguen sin cerrar";
    const limpio = lineaLimpia(sucio);
    expect(limpio).not.toMatch(/[\n\r\t]/);
    expect(limpio).toBe("24 entrevistas ya pasaron y siguen sin cerrar");
  });

  it("recorta lo larguísimo en vez de mandarlo entero", () => {
    const largo = lineaLimpia("x".repeat(400));
    expect(largo.length).toBeLessThanOrEqual(200);
    expect(largo.endsWith("…")).toBe(true);
  });

  it("las líneas reales pasan el filtro sin cambiar", () => {
    for (const l of [lineaDeCitas(24), lineaDeInversion(37, "2026-12")]) {
      expect(lineaLimpia(l)).toBe(l);
    }
  });
});
