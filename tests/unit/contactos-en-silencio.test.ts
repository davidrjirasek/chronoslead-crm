import { describe, expect, it } from "vitest";

/**
 * 175 — Quién entra en la lista de reenganche.
 *
 * Cerritos tenía ~1000 tratos abiertos sin que el cliente hablara hace más de
 * una semana. No son mil oportunidades: 635 son gente que escribió «hola» una
 * vez desde un anuncio. Los que valen son los que el agente ya movió de etapa.
 *
 * Y la regla que protege el número: a quien YA le escribimos no se le vuelve a
 * escribir. Insistirle a quien nos ignoró es la forma más rápida de que
 * reporte el WhatsApp del negocio — y ese número es por donde entra toda la
 * admisión.
 */

const DIAS = 7;
const DIAS_SIN_INSISTIR = 30;

/** La misma condición que aplica el filtro `?silencio=`. */
function esCandidato(
  c: { ultimoEntrante: string | null; creada: string; ultimaPlantilla: string | null },
  ahora: Date
): boolean {
  const corte = ahora.getTime() - DIAS * 86_400_000;
  const base = Date.parse(c.ultimoEntrante ?? c.creada);
  if (base >= corte) return false;
  if (c.ultimaPlantilla === null) return true;
  const corteEnvio = ahora.getTime() - DIAS_SIN_INSISTIR * 86_400_000;
  return Date.parse(c.ultimaPlantilla) < corteEnvio;
}

const AHORA = new Date("2026-12-24T12:00:00Z");

describe("a quién se puede reenganchar", () => {
  it("entra quien no habla hace más de una semana", () => {
    expect(
      esCandidato({ ultimoEntrante: "2026-12-10T12:00:00Z", creada: "2026-12-01T00:00:00Z", ultimaPlantilla: null }, AHORA)
    ).toBe(true);
  });

  it("NO entra quien escribió ayer", () => {
    expect(
      esCandidato({ ultimoEntrante: "2026-12-23T12:00:00Z", creada: "2026-12-01T00:00:00Z", ultimaPlantilla: null }, AHORA)
    ).toBe(false);
  });

  it("quien nunca escribió se mide desde que se creó la conversación", () => {
    expect(
      esCandidato({ ultimoEntrante: null, creada: "2026-11-01T00:00:00Z", ultimaPlantilla: null }, AHORA)
    ).toBe(true);
    expect(
      esCandidato({ ultimoEntrante: null, creada: "2026-12-23T00:00:00Z", ultimaPlantilla: null }, AHORA)
    ).toBe(false);
  });

  it("NO entra quien ya recibió una plantilla este mes", () => {
    expect(
      esCandidato(
        { ultimoEntrante: "2026-11-01T12:00:00Z", creada: "2026-10-01T00:00:00Z", ultimaPlantilla: "2026-12-22T10:00:00Z" },
        AHORA
      )
    ).toBe(false);
  });

  it("pero sí quien la recibió hace más de un mes", () => {
    expect(
      esCandidato(
        { ultimoEntrante: "2026-11-01T12:00:00Z", creada: "2026-10-01T00:00:00Z", ultimaPlantilla: "2026-10-15T10:00:00Z" },
        AHORA
      )
    ).toBe(true);
  });

  it("mandarle un mensaje NO lo saca del silencio: el silencio es del cliente", () => {
    // Si contara nuestro envío como actividad, tres seguimientos harían
    // desaparecer de la lista justo a quien hay que recuperar.
    const c = { ultimoEntrante: "2026-12-01T12:00:00Z", creada: "2026-11-01T00:00:00Z", ultimaPlantilla: "2026-10-01T00:00:00Z" };
    expect(esCandidato(c, AHORA)).toBe(true);
  });
});
