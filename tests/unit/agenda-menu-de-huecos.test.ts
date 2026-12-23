import { describe, expect, it } from "vitest";
import { menuDeHuecos, spreadByDay } from "@/server/agenda/spread";

/**
 * 172 — El menú que ve la familia.
 *
 * El caso real: Colegio Cerritos, 14 y 17 de diciembre de 2026. El agente
 * ofrecía tres horarios, la madre pedía otro día, y el agente repetía los
 * mismos tres. No era el modelo: el reparto por días existía y se tiraba al
 * mostrar «los tres primeros», que con tres huecos por día caen siempre en el
 * mismo día.
 */

const ASUNCION = "America/Asuncion";

/** Huecos reales de Cerritos: 08:00, 08:40, 09:20… en días sucesivos. */
function huecos(dias: string[], cuantos: number) {
  const out: { startUtc: string; endUtc: string; label: string }[] = [];
  for (const dia of dias) {
    for (let i = 0; i < cuantos; i++) {
      const h = 11 + Math.floor((i * 40) / 60); // 08:00 Asunción = 11:00 UTC
      const m = (i * 40) % 60;
      const start = `${dia}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000Z`;
      out.push({ startUtc: start, endUtc: start, label: `${dia} ${h}:${m}` });
    }
  }
  return out;
}

const reparto = (dias: string[], porDia: number) =>
  spreadByDay(huecos(dias, porDia), {
    timezone: ASUNCION,
    limit: 12,
    perDay: 3,
    now: new Date("2026-12-21T12:00:00.000Z"),
  });

describe("menuDeHuecos", () => {
  it("con tres días disponibles ofrece los TRES, no tres horas de uno", () => {
    // Esto es exactamente lo que falló: martes, miércoles y jueves con
    // horarios libres, y la familia solo veía el martes.
    const menu = menuDeHuecos(reparto(["2026-12-22", "2026-12-23", "2026-12-24"], 3), 3);
    expect(new Set(menu.map((s) => s.dayIso)).size).toBe(3);
  });

  it("con un solo día disponible muestra tres horas de ese día", () => {
    const menu = menuDeHuecos(reparto(["2026-12-22"], 3), 3);
    expect(menu).toHaveLength(3);
    expect(new Set(menu.map((s) => s.dayIso)).size).toBe(1);
  });

  it("con dos días no pierde ninguno de los dos", () => {
    const menu = menuDeHuecos(reparto(["2026-12-22", "2026-12-23"], 3), 3);
    expect(new Set(menu.map((s) => s.dayIso))).toEqual(
      new Set(["2026-12-22", "2026-12-23"])
    );
    expect(menu).toHaveLength(3);
  });

  it("sale en orden cronológico, que es como se lee", () => {
    const menu = menuDeHuecos(reparto(["2026-12-22", "2026-12-23", "2026-12-24"], 3), 3);
    const ordenado = [...menu].sort((a, b) => a.startUtc.localeCompare(b.startUtc));
    expect(menu).toEqual(ordenado);
  });

  it("un día con una sola hora libre no bloquea a los demás", () => {
    const uno = spreadByDay(
      [...huecos(["2026-12-22"], 1), ...huecos(["2026-12-23"], 3)],
      { timezone: ASUNCION, limit: 12, perDay: 3, now: new Date("2026-12-21T12:00:00.000Z") }
    );
    const menu = menuDeHuecos(uno, 3);
    expect(new Set(menu.map((s) => s.dayIso)).size).toBe(2);
    expect(menu).toHaveLength(3);
  });

  it("nunca devuelve más que el tope, ni repite un hueco", () => {
    const menu = menuDeHuecos(reparto(["2026-12-22", "2026-12-23", "2026-12-24"], 3), 3);
    expect(menu).toHaveLength(3);
    expect(new Set(menu.map((s) => s.startUtc)).size).toBe(3);
  });

  it("sin huecos, o con tope cero, no revienta", () => {
    expect(menuDeHuecos([], 3)).toEqual([]);
    expect(menuDeHuecos(reparto(["2026-12-22"], 3), 0)).toEqual([]);
  });
});
