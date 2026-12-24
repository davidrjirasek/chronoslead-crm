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
  /**
   * Las líneas son CLÁUSULAS: el texto fijo de cada plantilla las envuelve.
   * La primera versión mandaba una frase genérica —«quedó algo sin cargar»—
   * y el dueño la frenó: un aviso vago se ignora, y entonces el día que
   * importa tampoco se lee. Ahora cada quien recibe su instrucción.
   */
  it("las citas se cuentan bien en singular y en plural", () => {
    expect(lineaDeCitas(1)).toBe("quedó 1 entrevista");
    expect(lineaDeCitas(24)).toBe("quedaron 24 entrevistas");
  });

  it("la pauta también", () => {
    expect(lineaDeInversion(1)).toBe("llegó 1 conversación por anuncio");
    expect(lineaDeInversion(37)).toBe("llegaron 37 conversaciones por anuncio");
  });

  it("encajan en la frase de su plantilla sin quedar raras", () => {
    expect(`Hola Samantha: ${lineaDeCitas(5)} sin cerrar en ChronosLead.`).toBe(
      "Hola Samantha: quedaron 5 entrevistas sin cerrar en ChronosLead."
    );
    expect(
      `Hola Sara: este mes ${lineaDeInversion(1)} y la inversión en pauta todavía no está cargada.`
    ).toBe(
      "Hola Sara: este mes llegó 1 conversación por anuncio y la inversión en pauta todavía no está cargada."
    );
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
    for (const l of [lineaDeCitas(24), lineaDeInversion(37)]) {
      expect(lineaLimpia(l)).toBe(l);
    }
  });
});
