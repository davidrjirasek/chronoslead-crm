import { describe, expect, it } from "vitest";
import {
  camposEsperados,
  esValorDePlantilla,
  limpiarValor,
  resumenDeFicha,
  type CampoEsperado,
} from "@/lib/bookings/resumen-de-ficha";

/**
 * 171 — El resumen que viaja en el aviso de cita.
 *
 * Lo que se cuida acá no es la estética. Meta rechaza un valor de variable con
 * saltos de línea o tabulaciones, y un rechazo no produce un aviso feo:
 * produce **ningún aviso**, y el equipo recibe a la familia sin saber quién
 * es. Por eso la limpieza se prueba campo por campo.
 */

const CERRITOS: CampoEsperado[] = [
  { clave: "encargado", etiqueta: "Encargado" },
  { clave: "alumno", etiqueta: "Alumno" },
  { clave: "grado", etiqueta: "Grado" },
  { clave: "plan", etiqueta: "Plan" },
];

describe("limpiarValor", () => {
  it("saca los saltos de línea, que son los que tumban el envío", () => {
    expect(limpiarValor("Jorge\nPscherer")).toBe("Jorge Pscherer");
    expect(limpiarValor("1.º\tAño BTI")).toBe("1.º Año BTI");
    expect(limpiarValor("Plan    Full")).toBe("Plan Full");
  });

  it("recorta lo larguísimo en vez de mandarlo entero", () => {
    const parrafo = "a".repeat(200);
    const salida = limpiarValor(parrafo);
    expect(salida.length).toBeLessThanOrEqual(60);
    expect(salida.endsWith("…")).toBe(true);
  });

  it("lo que no es texto no rompe nada", () => {
    expect(limpiarValor(undefined)).toBe("");
    expect(limpiarValor(null)).toBe("");
    expect(limpiarValor({ a: 1 })).toBe("");
    expect(limpiarValor(7)).toBe("7");
  });
});

describe("resumenDeFicha", () => {
  it("arma la línea con los cuatro campos de Cerritos", () => {
    const r = resumenDeFicha(
      {
        encargado: "Jorge Pscherer",
        alumno: "Eugenia Pscherer",
        grado: "1.º Año BTI",
        plan: "Plan Full",
      },
      CERRITOS
    );
    expect(r).toBe(
      "Encargado: Jorge Pscherer · Alumno: Eugenia Pscherer · Grado: 1.º Año BTI · Plan: Plan Full"
    );
  });

  it("lo que falta se NOMBRA, no desaparece", () => {
    // El pedido del cliente: poder distinguir «no lo preguntamos» de «no lo
    // sabemos», para pedirlo antes de que la familia llegue.
    const r = resumenDeFicha({ encargado: "Jorge Pscherer", alumno: "Eugenia" }, CERRITOS);
    expect(r).toContain("Grado: no lo indicó");
    expect(r).toContain("Plan: no lo indicó");
  });

  it("sin campos esperados no hay resumen, y el aviso queda como siempre", () => {
    expect(resumenDeFicha({ alumno: "Eugenia" }, [])).toBe("");
  });

  it("una ficha vacía igual arma la línea, toda en «no lo indicó»", () => {
    const r = resumenDeFicha({}, CERRITOS);
    expect(r.split(" · ")).toHaveLength(4);
    expect(r).not.toMatch(/undefined|null/);
  });

  it("el resumen entero nunca sale con algo que Meta rechace", () => {
    const r = resumenDeFicha(
      { encargado: "Jorge\nPscherer", alumno: "Eugenia\tP", grado: "7.º     Grado", plan: "Full" },
      CERRITOS
    );
    expect(esValorDePlantilla(r)).toBe(true);
  });

  it("se recorta si el conjunto se va de largo", () => {
    const largos = Object.fromEntries(CERRITOS.map((c) => [c.clave, "x".repeat(200)]));
    expect(resumenDeFicha(largos, CERRITOS).length).toBeLessThanOrEqual(450);
  });
});

describe("esValorDePlantilla", () => {
  it("rechaza lo que Meta rechaza", () => {
    expect(esValorDePlantilla("Alumno: Eugenia")).toBe(true);
    expect(esValorDePlantilla("")).toBe(false);
    expect(esValorDePlantilla("uno\ndos")).toBe(false);
    expect(esValorDePlantilla("uno\tdos")).toBe(false);
    expect(esValorDePlantilla("uno    dos")).toBe(false);
  });
});

describe("camposEsperados", () => {
  it("lee lo que vino de la base", () => {
    expect(
      camposEsperados([
        { clave: "alumno", etiqueta: "Alumno" },
        { clave: "grado", etiqueta: "Grado" },
      ])
    ).toEqual([
      { clave: "alumno", etiqueta: "Alumno" },
      { clave: "grado", etiqueta: "Grado" },
    ]);
  });

  it("sin etiqueta usa la clave, que es mejor que nada", () => {
    expect(camposEsperados([{ clave: "plan" }])).toEqual([{ clave: "plan", etiqueta: "plan" }]);
  });

  it("descarta la basura sin tirar el resto", () => {
    // La columna es jsonb: lo escribió una versión anterior o una mano.
    expect(camposEsperados([null, 7, {}, { etiqueta: "Sin clave" }, { clave: "ok" }])).toEqual([
      { clave: "ok", etiqueta: "ok" },
    ]);
  });

  it("lo que no es una lista no existe", () => {
    expect(camposEsperados(null)).toEqual([]);
    expect(camposEsperados("grado")).toEqual([]);
  });
});

describe("el orden de las variables es contrato con Meta", () => {
  it("un campo que la familia no dijo sale como «no lo indicó», no como hueco", () => {
    // Meta rechaza un valor vacío, y un rechazo deja al equipo sin aviso. Que
    // el hueco nunca quede vacío es lo que sostiene todo lo demás.
    const valores = [
      { clave: "alumno", valor: "Eugenia Pscherer" },
      { clave: "grado", valor: undefined },
      { clave: "plan", valor: "" },
    ].map((d) => limpiarValor(d.valor) || "no lo indicó");

    expect(valores).toEqual(["Eugenia Pscherer", "no lo indicó", "no lo indicó"]);
    expect(valores.every(esValorDePlantilla)).toBe(true);
  });
});
