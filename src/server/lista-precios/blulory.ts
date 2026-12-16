import type { Celda } from "./xlsx";

/**
 * 167 — El formato del Excel semanal de Blulory, traducido a filas.
 *
 * Una sola hoja, con TRES grupos de columnas lado a lado:
 *   stock · producto · precio final · precio mayorista
 * en las posiciones 0-3, 5-8 y 10-13. Entre los productos hay filas de título
 * de sección («DEPORTIVOS», «MAS BARATOS», «EBIKES , SCOOTER»): una celda de
 * texto en la columna de producto, sin precios. El título vale para las
 * filas que vienen debajo EN ESE GRUPO de columnas.
 *
 * Es la traducción fiel de `clientes/blulory/lista-precios-a-bloques.py`,
 * el script con el que se cargaron a mano las listas del 1 y del 15 de
 * diciembre de 2026. Si el Excel cambia de forma, esto lo rechaza con un
 * motivo en vez de adivinar: adivinar columnas es poner precios inventados
 * en la boca del agente.
 */

export type FilaDeProducto = {
  seccion: string;
  producto: string;
  stock: number | null;
  finalUsd: number | null;
  mayoristaUsd: number | null;
};

export class FormatoError extends Error {
  constructor(
    public readonly code: "vacio" | "sin_productos" | "sin_precios",
    message: string
  ) {
    super(message);
  }
}

const GRUPOS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 1, 2, 3],
  [5, 6, 7, 8],
  [10, 11, 12, 13],
];

/**
 * Lo que entra al conocimiento: movilidad eléctrica y sus accesorios de
 * energía. Los accesorios chicos (candados, cámaras) quedan afuera: con la
 * regla de redondeo a los 100.000 un candado de 20 US$ daría «Gs 400.000»,
 * y así se excluyó a mano en las cargas del 3 y el 15 de diciembre.
 */
const MOVILIDAD =
  /MOTOR|MOTO|BICI|BIKE|SCOOTER|CARRITO|TRICICLO|BATERIA|CARGADOR PARA AUTO/i;
/** Accesorios chicos que nombran al vehículo («MI ELECTRIC SCOOTER CABLE LOCK»). */
const ACCESORIO = /CABLE LOCK|CANDADO|CAMARA|CÁMARA|FUNDA|CASCO/i;

function numero(c: Celda): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (typeof c === "string") {
    const n = Number(c.replace(/[^\d.,-]/g, "").replace(",", "."));
    return Number.isFinite(n) && c.trim() !== "" ? n : null;
  }
  return null;
}

export function filasDeBlulory(hoja: Celda[][]): FilaDeProducto[] {
  if (hoja.length === 0) throw new FormatoError("vacio", "La hoja está vacía");
  const seccion = new Map<number, string>();
  const out: FilaDeProducto[] = [];
  let conPrecio = 0;
  for (const fila of hoja) {
    for (const [iStock, iNombre, iFinal, iMayor] of GRUPOS) {
      const nombre = fila[iNombre];
      if (typeof nombre !== "string" || !nombre.trim()) continue;
      const finalUsd = numero(fila[iFinal] ?? null);
      const mayoristaUsd = numero(fila[iMayor] ?? null);
      if (finalUsd === null && mayoristaUsd === null) {
        // Fila de sección: texto sin precios.
        seccion.set(iNombre, nombre.trim());
        continue;
      }
      conPrecio++;
      const sec = seccion.get(iNombre) ?? "";
      if (!MOVILIDAD.test(nombre) && !MOVILIDAD.test(sec)) continue;
      if (ACCESORIO.test(nombre)) continue;
      out.push({
        seccion: sec,
        producto: nombre.replace(/\s+/g, " ").trim(),
        stock: numero(fila[iStock] ?? null),
        finalUsd,
        mayoristaUsd,
      });
    }
  }
  if (conPrecio === 0) {
    throw new FormatoError(
      "sin_precios",
      "No encontré productos con precio. Esperaba la lista de Blulory: tres grupos de columnas con stock, producto, precio final y precio mayorista"
    );
  }
  if (out.length === 0) {
    throw new FormatoError(
      "sin_productos",
      "La hoja tiene precios pero ninguna moto, bicicleta ni scooter. ¿Es la lista correcta?"
    );
  }
  return out;
}
