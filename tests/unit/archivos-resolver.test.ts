import { describe, expect, it } from "vitest";
import {
  candidatosAmbiguos,
  resolverArchivo,
} from "@/server/archivos/resolver";

/**
 * 166 — El candado.
 *
 * El caso que estas pruebas protegen es el de Jerovia: un catálogo sin precios
 * que se comparte y otro con precios y margen mayorista que no debe salir
 * nunca. Lo que se verifica no es solo que resuelva bien, sino sobre todo que
 * NO resuelva cuando no está seguro.
 */

const ARCHIVOS = [
  { id: "arc_1", nombre: "Catálogo 2027" },
  { id: "arc_2", nombre: "Catálogo 2027 mayorista" },
  { id: "arc_3", nombre: "Brochure de admisiones" },
];

describe("resolverArchivo — lo que SÍ resuelve", () => {
  it("el nombre exacto", () => {
    expect(resolverArchivo("Catálogo 2027", ARCHIVOS)?.id).toBe("arc_1");
  });

  it("en minúsculas, porque nadie escribe con mayúsculas por chat", () => {
    expect(resolverArchivo("catálogo 2027", ARCHIVOS)?.id).toBe("arc_1");
  });

  it("con espacios de más alrededor", () => {
    expect(resolverArchivo("  Catálogo 2027  ", ARCHIVOS)?.id).toBe("arc_1");
  });

  it("tolera una coletilla entre paréntesis, la lección de GLM", () => {
    // El modelo copia las aclaraciones que ve junto al nombre: con
    // «Matriculado (ganado)» nadie llegaba a ganado. Acá no puede pasar.
    expect(resolverArchivo("Catálogo 2027 (PDF)", ARCHIVOS)?.id).toBe("arc_1");
  });

  it("prefiere el nombre real antes que recortarle el paréntesis", () => {
    const conParentesis = [
      { id: "arc_x", nombre: "Catálogo 2027 (sin precios)" },
      { id: "arc_y", nombre: "Catálogo 2027" },
    ];
    expect(resolverArchivo("Catálogo 2027 (sin precios)", conParentesis)?.id).toBe(
      "arc_x"
    );
  });
});

describe("resolverArchivo — lo que NO resuelve, que es lo importante", () => {
  it("un archivo que no existe: devuelve null, no «el más parecido»", () => {
    expect(resolverArchivo("Lista de precios interna", ARCHIVOS)).toBeNull();
  });

  it("un nombre PARCIAL no alcanza, aunque solo uno lo contenga", () => {
    // «Brochure» está dentro de «Brochure de admisiones», pero adivinar es
    // justo lo que esta función no hace.
    expect(resolverArchivo("Brochure", ARCHIVOS)).toBeNull();
  });

  it("un nombre con una errata no se corrige solo", () => {
    expect(resolverArchivo("Catalogo 2027", ARCHIVOS)).toBeNull();
  });

  it("una cadena vacía o de espacios", () => {
    expect(resolverArchivo("", ARCHIVOS)).toBeNull();
    expect(resolverArchivo("   ", ARCHIVOS)).toBeNull();
  });

  it("sin archivos cargados no hay nada que resolver", () => {
    expect(resolverArchivo("Catálogo 2027", [])).toBeNull();
  });

  it("NUNCA devuelve el de precios cuando le piden el otro", () => {
    // La prueba que da sentido a toda la spec.
    const pedidos = [
      "catálogo",
      "el catálogo",
      "Catalogo",
      "catálogo 2027 sin precios",
      "catálogo de precios",
    ];
    for (const p of pedidos) {
      const r = resolverArchivo(p, ARCHIVOS);
      expect(r?.id, `«${p}» no puede resolver al de precios`).not.toBe("arc_2");
    }
  });
});

describe("candidatosAmbiguos — cuándo hay que preguntar", () => {
  it("«catálogo» a secas da dos candidatos: se pregunta, no se elige", () => {
    const c = candidatosAmbiguos("catálogo", ARCHIVOS);
    expect(c.map((x) => x.id).sort()).toEqual(["arc_1", "arc_2"]);
  });

  it("un pedido que apunta a uno solo no es ambiguo", () => {
    expect(candidatosAmbiguos("mayorista", ARCHIVOS)).toHaveLength(0);
  });

  it("un pedido que no apunta a ninguno tampoco", () => {
    expect(candidatosAmbiguos("menú del día", ARCHIVOS)).toHaveLength(0);
  });

  it("no se dispara con fragmentos de una o dos letras", () => {
    expect(candidatosAmbiguos("ca", ARCHIVOS)).toHaveLength(0);
  });
});
