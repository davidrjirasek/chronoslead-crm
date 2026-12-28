import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { esMia } from "@/components/inbox/helpers";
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
