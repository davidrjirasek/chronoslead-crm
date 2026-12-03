import { describe, expect, it } from "vitest";
import { urlDeEnlace } from "@/server/platform/access-link";

/**
 * 164 — El enlace de acceso también sirve en la edición de un solo negocio,
 * donde no hay BASE_DOMAIN: el host tiene que salir de APP_BASE_URL. Antes
 * daba `https:///activar/…`, que no abre.
 */
describe("urlDeEnlace sin BASE_DOMAIN", () => {
  it("toma el host (y el puerto) de APP_BASE_URL", () => {
    expect(urlDeEnlace(null, "", "tok", "https://blulory.chronoslead.com")).toBe(
      "https://blulory.chronoslead.com/activar/tok"
    );
    expect(urlDeEnlace("principal", "", "tok", "http://localhost:3000")).toBe(
      "http://localhost:3000/activar/tok"
    );
  });

  it("con BASE_DOMAIN sigue armando el subdominio del cliente", () => {
    expect(
      urlDeEnlace("castell-muebles", "chronoslead.com", "tok", "https://chronoslead.com")
    ).toBe("https://castell-muebles.chronoslead.com/activar/tok");
  });

  it("sin APP_BASE_URL utilizable no revienta", () => {
    expect(urlDeEnlace(null, "", "tok", "")).toBe("https:///activar/tok");
  });
});
