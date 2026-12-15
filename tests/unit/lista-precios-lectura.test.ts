import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leerPrimeraHoja, XlsxError } from "@/server/lista-precios/xlsx";
import { filasDeBlulory, FormatoError } from "@/server/lista-precios/blulory";
import { agruparModelos, familiaYColor } from "@/server/lista-precios/modelos";
import { formatoGs, precioEnGuaranies } from "@/server/lista-precios/precios";
import { diferencias } from "@/server/lista-precios/diff";
import { generarBloques, TOPE_ENTRADA } from "@/server/lista-precios/bloques";
import { parseListaPreciosFlag } from "@/server/lista-precios/flag";

const FIX = "tests/unit/fixtures/lista-precios";
const dic01 = () => readFileSync(`${FIX}/lista-2026-12-01.xlsx`);
const dic15 = () => readFileSync(`${FIX}/lista-2026-12-15.xlsx`);
const modelosDe = (buf: Buffer) => agruparModelos(filasDeBlulory(leerPrimeraHoja(buf)));

describe("167 · bandera LISTA_PRECIOS", () => {
  it("apagada por defecto, y solo «on» la enciende", () => {
    expect(parseListaPreciosFlag(undefined)).toBe(false);
    expect(parseListaPreciosFlag("")).toBe(false);
    expect(parseListaPreciosFlag("off")).toBe(false);
    expect(parseListaPreciosFlag("on")).toBe(true);
    expect(parseListaPreciosFlag("ON")).toBe(true);
  });
});

describe("167 · lector .xlsx sin dependencias", () => {
  it("lee la primera hoja del Excel real del 15-dic (texto, números y fórmulas con valor)", () => {
    const hoja = leerPrimeraHoja(dic15());
    expect(hoja.length).toBeGreaterThan(40);
    const planas = hoja.flat();
    expect(planas).toContain("BLULORY MOTORCYRCLE U2 BLACK 1000W 60V 20AH GRAFENO");
    expect(planas.filter((c) => typeof c === "number").length).toBeGreaterThan(100);
  });
  it("rechaza lo que no es un .xlsx", () => {
    expect(() => leerPrimeraHoja(Buffer.from("hola"))).toThrow(XlsxError);
    expect(() => leerPrimeraHoja(Buffer.alloc(0))).toThrow(XlsxError);
  });
});

describe("167 · formato Blulory", () => {
  it("saca una fila por color, con su sección, de los tres grupos de columnas", () => {
    const filas = filasDeBlulory(leerPrimeraHoja(dic15()));
    const u2 = filas.filter((f) => f.producto.startsWith("BLULORY MOTORCYRCLE U2 ") && !f.producto.includes("PRO"));
    expect(u2.length).toBe(4);
    expect(u2[0]).toMatchObject({ finalUsd: 700, mayoristaUsd: 620 });
    expect(u2[0]!.seccion).toMatch(/MOTOS ELECTRICAS/);
    const deportivos = filas.filter((f) => f.seccion === "DEPORTIVOS");
    expect(deportivos.map((f) => f.producto).join(" ")).toMatch(/SEATTLE/);
  });
  it("deja afuera lo que no es movilidad (celulares, candados, cámaras)", () => {
    const filas = filasDeBlulory(leerPrimeraHoja(dic15()));
    expect(filas.some((f) => /CABLE LOCK|CAMARA|XIAOMI 15|REDMI/i.test(f.producto))).toBe(false);
  });
  it("rechaza una hoja sin productos", () => {
    expect(() => filasDeBlulory([])).toThrow(FormatoError);
    expect(() => filasDeBlulory([["a", "b", "c"]])).toThrow(FormatoError);
  });
});

describe("167 · familias y colores", () => {
  it("quita marca, tipo, ficha y color", () => {
    expect(familiaYColor("BLULORY MOTORCYRCLE U2 PRO BLACK 1000W 60V 20AH GRAFENO")).toEqual({ familia: "U2 PRO", color: "negro" });
    expect(familiaYColor("BLULORY MOTORCYRCLE DALLAS WITH GUARDS LIGHT GREEN 1000W 60V 20AH")).toEqual({
      familia: "DALLAS (GUARDS)",
      color: "verde claro",
    });
    expect(familiaYColor("BLULORY ELECTRIC BIKE 12INCH CS01 500W LITIUM BLACK/BLUE")).toEqual({ familia: "CS01", color: "negro/azul" });
  });
  it("agrupa los colores de la U2 y suma el stock; el 15-dic trae 49 modelos", () => {
    const modelos = modelosDe(dic15());
    expect(modelos.length).toBe(49);
    const u2 = modelos.find((m) => m.clave === "U2")!;
    expect(u2).toMatchObject({ nombre: "U2", grupo: "motos", finalUsd: 700, mayoristaUsd: 620, potenciaW: 1000, bateria: "60 V 20 Ah" });
    expect(u2.colores).toEqual(["negro", "verde", "blanco", "azul"]);
    expect(u2.stock).toBe(148);
    expect(modelos.find((m) => m.clave === "BATERIA DE LITIO PARA SERIE V8")!.nombre).toBe("Batería de litio para serie V8");
    expect(modelos.find((m) => m.clave === "CS01")!.grupo).toBe("bicis");
  });
});

describe("167 · la regla de precio", () => {
  it("suma gastos, multiplica por la cotización y redondea hacia arriba a los 100.000", () => {
    expect(precioEnGuaranies(310, 6300, 40)).toBe(2_300_000); // (350 × 6300 = 2.205.000)
    expect(precioEnGuaranies(700, 6300, 40)).toBe(4_700_000); // 4.662.000
    expect(precioEnGuaranies(1350, 6300, 40)).toBe(8_800_000); // 8.757.000
    expect(formatoGs(4_900_000)).toBe("Gs 4.900.000");
  });
  it("el ejemplo del dueño: 4.865.000 redondea a 4.900.000, y un múltiplo exacto no sube", () => {
    expect(Math.ceil(4_865_000 / 100_000) * 100_000).toBe(4_900_000);
    expect(precioEnGuaranies(960, 5000, 40)).toBe(5_000_000);
  });
});

describe("167 · diferencias semana a semana", () => {
  it("del 1-dic al 15-dic: sube la N8 mayorista, y salen nueve modelos", () => {
    const d = diferencias(modelosDe(dic01()), modelosDe(dic15()));
    expect(d.conVigente).toBe(true);
    expect(d.altas).toEqual([]);
    expect(d.bajas.map((m) => m.nombre)).toContain("G80");
    expect(d.bajas.length).toBe(9);
    expect(d.cambios).toEqual([
      { clave: "N8", nombre: "N8", antes: { finalUsd: 720, mayoristaUsd: 620 }, ahora: { finalUsd: 720, mayoristaUsd: 680 } },
    ]);
  });
  it("sin lista vigente no hay altas: es la primera carga", () => {
    const d = diferencias(null, modelosDe(dic15()));
    expect(d.conVigente).toBe(false);
    expect(d.altas).toEqual([]);
    expect(d.total).toBe(49);
  });
});

describe("167 · los bloques que lee el agente", () => {
  const p = { vigenteDesde: "lunes 14 de diciembre de 2026", cotizacion: 6300, gastosUsd: 40 };
  it("dos bloques, cada uno bajo el tope de una entrada de conocimiento", () => {
    const b = generarBloques(modelosDe(dic15()), [], p);
    expect(b.map((x) => x.titulo)).toEqual(["Motos eléctricas Blulory", "Bicicletas eléctricas y scooters"]);
    for (const x of b) expect(x.texto.length).toBeLessThanOrEqual(TOPE_ENTRADA);
  });
  it("dice los precios como los dijo el dueño: US$ de lista y guaraníes finales, sin stock exacto", () => {
    const [motos, bicis] = generarBloques(modelosDe(dic15()), [], p);
    expect(motos!.texto).toContain("- Austin (350 W, 48 V 12 Ah): US$ 310 (Gs 2.300.000) / US$ 260 (Gs 1.900.000). Colores: rosa, azul.");
    expect(motos!.texto).toContain("vigente desde el lunes 14 de diciembre de 2026");
    expect(motos!.texto).toContain("cotización de 6.300");
    expect(motos!.texto).not.toMatch(/\b148\b/);
    expect(bicis!.texto).toContain("CS01 (500 W): US$ 300 (Gs 2.200.000) / US$ 280 (Gs 2.100.000)");
  });
  it("los modelos que salieron se listan como agotados, para que no los ofrezca", () => {
    const d = diferencias(modelosDe(dic01()), modelosDe(dic15()));
    const [motos, bicis] = generarBloques(modelosDe(dic15()), d.bajas, p);
    expect(motos!.texto).toMatch(/No figuran esta semana[\s\S]*- Greece/);
    expect(bicis!.texto).toMatch(/No figuran esta semana[\s\S]*- G80/);
  });
  it("un bloque que se pasa del tope se parte, nunca se trunca", () => {
    const muchos = Array.from({ length: 400 }, (_, i) => ({
      ...modelosDe(dic15())[0]!,
      clave: `M${i}`,
      nombre: `Modelo ${i}`,
      grupo: "motos" as const,
    }));
    const b = generarBloques(muchos, [], p);
    expect(b.length).toBeGreaterThan(1);
    for (const x of b) expect(x.texto.length).toBeLessThanOrEqual(TOPE_ENTRADA);
    expect(b.map((x) => x.texto).join("\n")).toContain("Modelo 399");
  });
});
