import { describe, expect, it } from "vitest";

/**
 * 175 — A quién se descarta, y a quién no.
 *
 * Mueve cientos de tratos de una vez. Lo que se protege acá es que no se
 * lleve puesto a nadie que todavía estaba en juego: un trato descartado por
 * error desaparece del tablero y nadie se entera hasta que falta.
 */

const DIAS = 30;

/** Las tres condiciones duras que aplica `candidatosADescartar`. */
function esCandidato(
  l: {
    enPrimeraEtapa: boolean;
    archivado: boolean;
    mensajesEntrantes: number;
    ultimoEntrante: string | null;
  },
  ahora: Date
): boolean {
  if (!l.enPrimeraEtapa) return false;
  if (l.archivado) return false;
  if (l.mensajesEntrantes !== 1) return false;
  if (!l.ultimoEntrante) return false;
  return Date.parse(l.ultimoEntrante) < ahora.getTime() - DIAS * 86_400_000;
}

const AHORA = new Date("2026-12-26T12:00:00Z");
const base = {
  enPrimeraEtapa: true,
  archivado: false,
  mensajesEntrantes: 1,
  ultimoEntrante: "2026-10-01T12:00:00Z",
};

describe("a quién descarta el desagüe", () => {
  it("escribió una vez hace más de un mes y nunca avanzó", () => {
    expect(esCandidato(base, AHORA)).toBe(true);
  });

  it("NO toca a quien avanzó de etapa, por frío que esté", () => {
    // Que el agente lo haya movido a «Interesado» significa que preguntó
    // precio o requisitos. Ése se reengancha, no se tira.
    expect(esCandidato({ ...base, enPrimeraEtapa: false }, AHORA)).toBe(false);
  });

  it("NO toca a quien tuvo ida y vuelta", () => {
    // Con dos mensajes entrantes ya hubo conversación: no es un curioso.
    expect(esCandidato({ ...base, mensajesEntrantes: 2 }, AHORA)).toBe(false);
  });

  it("NO toca a quien escribió hace tres semanas", () => {
    expect(
      esCandidato({ ...base, ultimoEntrante: "2026-12-05T12:00:00Z" }, AHORA)
    ).toBe(false);
  });

  it("justo en el borde de los 30 días todavía no", () => {
    expect(
      esCandidato({ ...base, ultimoEntrante: "2026-11-26T12:00:00Z" }, AHORA)
    ).toBe(false);
    expect(
      esCandidato({ ...base, ultimoEntrante: "2026-11-26T11:59:00Z" }, AHORA)
    ).toBe(true);
  });

  it("NO toca a los archivados: ya los sacaron de la vista a mano", () => {
    expect(esCandidato({ ...base, archivado: true }, AHORA)).toBe(false);
  });

  it("NO toca a quien nunca escribió nada", () => {
    // Sin un mensaje entrante no hay «escribió una vez y desapareció»: es un
    // contacto cargado a mano, y ése no se descarta solo.
    expect(
      esCandidato({ ...base, mensajesEntrantes: 0, ultimoEntrante: null }, AHORA)
    ).toBe(false);
  });
});
