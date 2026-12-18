import { describe, expect, it } from "vitest";
import {
  enZona,
  etiquetaDeDia,
  etiquetaDeMes,
  grillaDelMes,
  mesesConTurnos,
  porDia,
  validarAgendamiento,
} from "@/lib/bookings/agendar-publico";

/**
 * 170 — Agendar desde la landing, sin login.
 *
 * Lo que se prueba acá es lo que no se ve. Una zona horaria mal aplicada no
 * rompe nada: produce una pantalla que ofrece las 09:20 y agenda a las 06:20,
 * y eso se descubre cuando la familia llega al colegio.
 *
 * Y la casilla de presencia del alumno: es la única regla del formulario cuyo
 * incumplimiento NO se arregla después. Un dato mal cargado se corrige; una
 * entrevista con dos personas esperando y el alumno que no vino, no.
 */

const ASUNCION = "America/Asuncion";

describe("enZona", () => {
  it("traduce el instante a la pared del negocio", () => {
    // Paraguay en diciembre: UTC-3.
    expect(enZona("2026-12-22T12:20:00.000Z", ASUNCION)).toEqual({
      dia: "2026-12-22",
      hora: "09:20",
    });
  });

  it("cruza de día cuando corresponde", () => {
    // 01:00 UTC del 23 son las 22:00 del 22 en Asunción.
    expect(enZona("2026-12-23T01:00:00.000Z", ASUNCION)).toEqual({
      dia: "2026-12-22",
      hora: "22:00",
    });
  });

  it("la medianoche es 00:00, no 24:00", () => {
    expect(enZona("2026-12-22T03:00:00.000Z", ASUNCION)?.hora).toBe("00:00");
  });

  it("un instante inválido no revienta la pantalla", () => {
    expect(enZona("mañana", ASUNCION)).toBeNull();
  });
});

describe("porDia", () => {
  const huecos = [
    { startUtc: "2026-12-22T11:00:00.000Z" }, // mar 08:00
    { startUtc: "2026-12-22T11:40:00.000Z" }, // mar 08:40
    { startUtc: "2026-12-23T11:00:00.000Z" }, // mié 08:00
  ];

  it("agrupa por día del negocio y conserva el orden", () => {
    const dias = porDia(huecos, ASUNCION);
    expect(dias.map((d) => d.dia)).toEqual(["2026-12-22", "2026-12-23"]);
    expect(dias[0]!.horarios.map((h) => h.hora)).toEqual(["08:00", "08:40"]);
  });

  it("no recorta: si un día tiene diez turnos, se muestran los diez", () => {
    // Recortar «para que entre» esconde justo el horario que a esa familia le
    // servía, y la manda a escribir por WhatsApp para preguntarlo.
    const muchos = Array.from({ length: 10 }, (_, i) => ({
      startUtc: new Date(Date.UTC(2026, 11, 22, 11, i * 40)).toISOString(),
    }));
    expect(porDia(muchos, ASUNCION)[0]!.horarios).toHaveLength(10);
  });

  it("sin huecos devuelve una lista vacía, no un día vacío", () => {
    expect(porDia([], ASUNCION)).toEqual([]);
  });

  it("descarta lo ilegible sin tirar el resto", () => {
    const dias = porDia([{ startUtc: "???" }, huecos[0]!], ASUNCION);
    expect(dias).toHaveLength(1);
  });
});

describe("etiquetaDeDia", () => {
  it("se lee como lo diría una persona", () => {
    const e = etiquetaDeDia("2026-12-22", ASUNCION);
    expect(e).toMatch(/martes/i);
    expect(e).toMatch(/22/);
    expect(e).toMatch(/diciembre/i);
    // Sin año ni huso: a quien agenda no le aportan nada.
    expect(e).not.toMatch(/2026|GMT|UTC/);
  });
});

describe("validarAgendamiento", () => {
  const completo = {
    nombre: "María",
    apellido: "Pérez",
    telefono: "+595 981 123456",
    alumno: "Juan Pérez",
    grado: "1.º Grado",
    plan: "Plan Full",
    startUtc: "2026-12-22T12:20:00.000Z",
    confirmaPresencia: true,
  };

  it("acepta un formulario completo y limpia el teléfono", () => {
    const r = validarAgendamiento(completo);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.datos.telefono).toBe("595981123456");
      expect(r.datos.nombreCompleto).toBe("María Pérez");
    }
  });

  it("SIN la casilla de presencia no agenda, aunque todo lo demás esté bien", () => {
    // La pantalla deshabilita el botón, pero eso se saltea en diez segundos
    // con las herramientas del navegador. Acá no se saltea.
    const r = validarAgendamiento({ ...completo, confirmaPresencia: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/presente/i);
  });

  it("una casilla que llega como texto no cuenta como marcada", () => {
    const r = validarAgendamiento({ ...completo, confirmaPresencia: "true" });
    expect(r.ok).toBe(false);
  });

  it("exige código de país en el teléfono", () => {
    // 0981 123456 son diez dígitos: válido en varios países. Asumir Paraguay
    // produciría un número silenciosamente equivocado.
    const r = validarAgendamiento({ ...completo, telefono: "0981 123456" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/código del país/i);
  });

  it("pide los datos del alumno, que son el motivo de la entrevista", () => {
    expect(validarAgendamiento({ ...completo, alumno: "  " }).ok).toBe(false);
    expect(validarAgendamiento({ ...completo, grado: "" }).ok).toBe(false);
    expect(validarAgendamiento({ ...completo, plan: "" }).ok).toBe(false);
  });

  it("sin horario elegido no sigue", () => {
    expect(validarAgendamiento({ ...completo, startUtc: "" }).ok).toBe(false);
    expect(validarAgendamiento({ ...completo, startUtc: "el martes" }).ok).toBe(false);
  });

  it("cada falta dice QUÉ falta, no «revisá los datos»", () => {
    const r = validarAgendamiento({ ...completo, nombre: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/nombre/i);
  });
});

describe("el calendario de mes", () => {
  it("lista los meses que tienen turnos, sin repetir y en orden", () => {
    expect(
      mesesConTurnos([{ dia: "2026-12-22" }, { dia: "2026-12-23" }, { dia: "2027-01-05" }])
    ).toEqual(["2026-12", "2027-01"]);
  });

  it("arma el mes de lunes a domingo, con los vecinos vacíos", () => {
    // El 1 de diciembre de 2026 cae martes: la primera celda de la grilla
    // tiene que estar vacía, no traer el 30 de noviembre.
    const filas = grillaDelMes("2026-12");
    expect(filas[0]![0]).toBeNull();
    expect(filas[0]![1]).toBe("2026-12-01");
    expect(filas.flat().filter(Boolean)).toHaveLength(31);
    expect(filas.every((f) => f.length === 7)).toBe(true);
  });

  it("un mes que arranca lunes no deja celdas vacías adelante", () => {
    // 1 de marzo de 2027 es lunes.
    expect(grillaDelMes("2027-03")[0]![0]).toBe("2027-03-01");
  });

  it("febrero de un año común tiene 28", () => {
    expect(grillaDelMes("2027-02").flat().filter(Boolean)).toHaveLength(28);
  });

  it("el encabezado se lee en castellano y sin día", () => {
    expect(etiquetaDeMes("2026-12")).toBe("Diciembre de 2026");
  });

  it("un mes ilegible no revienta la pantalla", () => {
    expect(grillaDelMes("diciembre")).toEqual([]);
  });
});
