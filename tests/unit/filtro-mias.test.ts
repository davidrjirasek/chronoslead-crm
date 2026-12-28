import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { asesoresDe, esMia, tomadaPorAsesor } from "@/components/inbox/helpers";
import { serializeConversation } from "@/server/inbox/queries";
import type { schema } from "@/lib/db";

const RAIZ = path.resolve(__dirname, "..", "..");
const leer = (p: string) => readFileSync(path.join(RAIZ, p), "utf8");

/**
 * 178 — El filtro «Mías» de la bandeja.
 *
 * Lo pidieron los vendedores de Blulory (28-dic-2026): cada uno quiere llegar
 * rápido a las conversaciones que tomó con «La tomo yo» (119). Hasta aquí el
 * DTO decía QUIÉN la tomó solo por nombre, y con eso no se puede filtrar: dos
 * personas pueden llamarse igual, y el nombre guardado es el de aquel momento.
 */

type Fila = typeof schema.conversation.$inferSelect;
type Contacto = typeof schema.contact.$inferSelect;

const contacto = {
  id: "ct_1",
  name: "Juan",
  phone: "5215512345678",
} as unknown as Contacto;

function fila(extra: Partial<Fila>): Fila {
  return {
    id: "cv_1",
    channel: "whatsapp",
    aiEnabled: true,
    handoffAt: null,
    handoffReason: null,
    handoffNote: null,
    takenBy: null,
    takenByName: null,
    takenAt: null,
    lastInboundAt: null,
    lastMessageAt: null,
    unreadCount: 0,
    ...extra,
  } as unknown as Fila;
}

describe("el DTO dice quién la tomó, por id (178)", () => {
  it("tomada: viaja el id junto con el nombre y la fecha", () => {
    const cuando = new Date("2026-12-28T15:00:00Z");
    const dto = serializeConversation(
      fila({ takenBy: "usr_ana", takenByName: "Ana", takenAt: cuando }),
      contacto
    );
    expect(dto.tomadaPor).toEqual({
      id: "usr_ana",
      nombre: "Ana",
      cuando: cuando.toISOString(),
    });
  });

  it("sin tomar sigue siendo null, como antes", () => {
    expect(serializeConversation(fila({}), contacto).tomadaPor).toBeNull();
  });
});

describe("qué es «mía» (178)", () => {
  const ana = { tomadaPor: { id: "usr_ana", nombre: "Ana", cuando: "" } };
  const luis = { tomadaPor: { id: "usr_luis", nombre: "Luis", cuando: "" } };
  const nadie = { tomadaPor: null };
  // Una fila con nombre pero sin id guardado.
  const sinId = { tomadaPor: { id: null, nombre: "Ana", cuando: "" } };
  const bandeja = [ana, luis, nadie, sinId];

  it("deja solo las que tomó el usuario actual", () => {
    expect(bandeja.filter((c) => esMia(c, "usr_ana"))).toEqual([ana]);
    expect(bandeja.filter((c) => esMia(c, "usr_luis"))).toEqual([luis]);
  });

  it("se compara por id, nunca por nombre", () => {
    // Si se comparara por nombre, `sinId` entraría como de Ana.
    expect(esMia(sinId, "usr_ana")).toBe(false);
  });

  it("sin usuario conocido nada es de nadie", () => {
    expect(bandeja.some((c) => esMia(c, null))).toBe(false);
    expect(bandeja.some((c) => esMia(c, undefined))).toBe(false);
    // Un id vacío tampoco «coincide» con una fila sin id.
    expect(esMia(sinId, "")).toBe(false);
  });
});

describe("el botón «Mías» en la lista (178)", () => {
  const lista = leer("src/components/inbox/conversation-list.tsx");

  it("filtra con esMia y el usuario que mira", () => {
    expect(lista).toMatch(/esMia\(c,\s*currentUserId\)/);
    expect(lista).toMatch(/filter === "mias"/);
  });

  it("se muestra siempre que se sepa quién mira, aunque cuente 0", () => {
    // Al revés que «Anuncios»: 0 acá dice algo («no tomaste ninguna») y es
    // la forma de descubrir que el filtro existe.
    expect(lista).toMatch(
      /if \(currentUserId\) \{\s*filtros\.push\(\{ id: "mias", label: "Mías", count: mias\.length \}\)/
    );
  });

  it("el usuario llega desde la sesión de la página, por el cliente", () => {
    expect(leer("src/app/(app)/inbox/page.tsx")).toMatch(
      /currentUserId=\{session\?\.userId \?\? null\}/
    );
    expect(leer("src/components/inbox/inbox-client.tsx")).toMatch(
      /currentUserId=\{currentUserId\}/
    );
  });
});

/**
 * 178 (ampliación) — «Tomadas por»: el selector por asesor del gerente.
 *
 * Lo pidió el gerente comercial de Blulory (28-dic-2026): «Mías» le sirve al
 * vendedor, pero él necesita ver las conversaciones de CADA vendedor para
 * saber cuántas tomó cada uno. Solo lo ve quien administra (`canConfigure`).
 */
describe("quiénes tomaron conversaciones (178, «Tomadas por»)", () => {
  const tomada = (id: string | null, nombre: string, cuando = "2026-12-28T10:00:00Z") => ({
    tomadaPor: { id, nombre, cuando },
  });
  const bandeja = [
    tomada("usr_kevin", "Kevin Leguizamon"),
    tomada("usr_ana", "Ana"),
    tomada("usr_kevin", "Kevin Leguizamon"),
    { tomadaPor: null },
    tomada(null, "Fantasma"),
    tomada("usr_kevin", "Kevin Leguizamon"),
    tomada("usr_luis", "Luis"),
  ];

  it("una entrada por persona, con cuántas tomó cada una", () => {
    expect(asesoresDe(bandeja)).toEqual([
      { id: "usr_ana", nombre: "Ana", count: 1 },
      { id: "usr_kevin", nombre: "Kevin Leguizamon", count: 3 },
      { id: "usr_luis", nombre: "Luis", count: 1 },
    ]);
  });

  it("ordena por nombre, no por orden de llegada", () => {
    const nombres = asesoresDe([
      tomada("u3", "Zoe"),
      tomada("u1", "ana"),
      tomada("u2", "Beto"),
    ]).map((a) => a.nombre);
    expect(nombres).toEqual(["ana", "Beto", "Zoe"]);
  });

  it("ignora las que nadie tomó y las que no guardaron id", () => {
    expect(asesoresDe([{ tomadaPor: null }, tomada(null, "Fantasma")])).toEqual([]);
    expect(asesoresDe([])).toEqual([]);
  });

  it("si la misma persona cambió de nombre, se muestra el más reciente", () => {
    const [a] = asesoresDe([
      tomada("usr_ana", "Ana", "2026-12-01T10:00:00Z"),
      tomada("usr_ana", "Ana García", "2026-12-20T10:00:00Z"),
      tomada("usr_ana", "Ana", "2026-11-01T10:00:00Z"),
    ]);
    expect(a).toEqual({ id: "usr_ana", nombre: "Ana García", count: 3 });
  });

  it("el filtrado por asesor deja solo las suyas, por id", () => {
    const deKevin = bandeja.filter((c) => tomadaPorAsesor(c, "usr_kevin"));
    expect(deKevin).toHaveLength(3);
    expect(deKevin.every((c) => c.tomadaPor?.id === "usr_kevin")).toBe(true);
    expect(bandeja.filter((c) => tomadaPorAsesor(c, "usr_ana"))).toHaveLength(1);
    // Sin id elegido no coincide nada, ni con la fila que no guardó id.
    expect(bandeja.some((c) => tomadaPorAsesor(c, null))).toBe(false);
    expect(bandeja.some((c) => tomadaPorAsesor(c, ""))).toBe(false);
    expect(tomadaPorAsesor(tomada(null, "Fantasma"), "usr_kevin")).toBe(false);
  });

  it("los contadores coinciden con lo que deja el filtro", () => {
    for (const a of asesoresDe(bandeja)) {
      expect(bandeja.filter((c) => tomadaPorAsesor(c, a.id))).toHaveLength(a.count);
    }
  });
});

describe("el selector «Tomadas por» en la lista (178)", () => {
  const lista = leer("src/components/inbox/conversation-list.tsx");

  it("solo se pinta bajo puedeFiltrarPorAsesor, y con alguien que mostrar", () => {
    expect(lista).toMatch(
      /puedeFiltrarPorAsesor && asesores\.length > 0 && \(\s*<select/
    );
    // Y la lista de asesores no se calcula siquiera para el vendedor.
    expect(lista).toMatch(
      /const asesores = puedeFiltrarPorAsesor \? asesoresDe\(conversations\) : \[\]/
    );
  });

  it("filtra con tomadaPorAsesor antes de contar, como la etapa", () => {
    expect(lista).toMatch(
      /\(stage === "all" \|\| c\.stageName === stage\) &&\s*\(asesor === "all" \|\| tomadaPorAsesor\(c, asesor\)\)/
    );
  });

  it("cada opción lleva el nombre y el contador entre paréntesis", () => {
    expect(lista).toMatch(/\{a\.nombre\} \(\{a\.count\}\)/);
  });

  it("el permiso llega desde la página: quien administra, por el cliente", () => {
    expect(leer("src/app/(app)/inbox/page.tsx")).toMatch(
      /puedeFiltrarPorAsesor=\{administra\}/
    );
    expect(leer("src/app/(app)/inbox/page.tsx")).toMatch(
      /const administra = canConfigure\(session\?\.role\)/
    );
    expect(leer("src/components/inbox/inbox-client.tsx")).toMatch(
      /puedeFiltrarPorAsesor=\{puedeFiltrarPorAsesor\}/
    );
  });
});
