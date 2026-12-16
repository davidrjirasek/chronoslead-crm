import { describe, expect, it, vi } from "vitest";

/**
 * 167 — Lo puro del almacenamiento y de las rutas: la etiqueta de vigencia
 * que lee el agente, la lectura de parámetros del formulario y la puerta
 * (bandera + rol). La transacción se verificó contra la base real en local.
 */

vi.mock("@/lib/db", () => ({ schema: {}, getDb: () => ({}) }));
vi.mock("@/server/whatsapp/media", () => ({
  saveMediaFile: vi.fn(),
  deleteMediaFile: vi.fn(),
  readMediaFile: vi.fn(),
}));

import { etiquetaDeVigencia, ListaPreciosError } from "@/server/lista-precios/store";
import { parametrosDe, puerta } from "@/server/lista-precios/http";

describe("167 · la fecha desde la que rige", () => {
  it("se le dice al agente en español, sin coma", () => {
    expect(etiquetaDeVigencia("2026-12-14")).toBe("lunes 14 de diciembre de 2026");
    expect(etiquetaDeVigencia("2026-11-30")).toBe("lunes 30 de noviembre de 2026");
  });
  it("una fecha rota se rechaza con un motivo", () => {
    expect(() => etiquetaDeVigencia("ayer")).toThrow(ListaPreciosError);
  });
});

describe("167 · parámetros del formulario", () => {
  const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
  it("acepta la cotización con puntos de miles y redondea", () => {
    expect(parametrosDe(form({ cotizacion: "6.300", gastosUsd: "40", vigenteDesde: "2026-12-14" }))).toEqual({
      cotizacion: 6300,
      gastosUsd: 40,
      vigenteDesde: "2026-12-14",
    });
  });
  it("sin cotización, 422", async () => {
    const r = parametrosDe(form({ gastosUsd: "40", vigenteDesde: "2026-12-14" }));
    expect(r).toBeInstanceOf(Response);
    expect((r as Response).status).toBe(422);
  });
});

describe("167 · la puerta", () => {
  const sesion = (role: string) => ({ userId: "u1", organizationId: "org1", role });
  it("sin bandera, 404: la ruta no existe", () => {
    vi.stubEnv("LISTA_PRECIOS", "");
    expect(puerta(sesion("owner"))?.status).toBe(404);
  });
  it("con bandera, un agente de bandeja recibe 403 y un administrador pasa", () => {
    vi.stubEnv("LISTA_PRECIOS", "on");
    expect(puerta(sesion("member"))?.status).toBe(403);
    expect(puerta(sesion("admin"))).toBeNull();
    expect(puerta(sesion("owner"))).toBeNull();
    vi.unstubAllEnvs();
  });
});
