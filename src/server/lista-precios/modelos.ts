import type { FilaDeProducto } from "./blulory";

/**
 * 167 — De filas por color a modelos por familia.
 *
 * El Excel trae una fila por color («U2 BLACK», «U2 GREEN»…). Al cliente se
 * le habla de la U2, con sus colores. Acá se junta: una familia es el nombre
 * del producto sin la marca, sin el tipo, sin la ficha técnica y sin el
 * color. Lo que queda («U2», «DALLAS (GUARDS)», «X2 PRO») es la clave.
 *
 * Las notas de stock siguen lo que se hizo a mano el 15-dic: «pocas unidades»
 * hasta 3 en total, «mucho stock» desde 80, y lo que diga la sección
 * («últimas unidades»). Nunca el número exacto: Blu no dice stock.
 */

export type Modelo = {
  /** Clave estable para comparar semana a semana. */
  clave: string;
  nombre: string;
  /** `motos` | `bicis` (bicicletas, scooters y sus accesorios). */
  grupo: "motos" | "bicis";
  seccion: string;
  potenciaW: number | null;
  bateria: string | null;
  colores: string[];
  stock: number;
  finalUsd: number | null;
  mayoristaUsd: number | null;
  /** «promoción», «últimas unidades»… lo que sale de la sección del Excel. */
  etiquetas: string[];
  /** Precios distintos entre colores de la misma familia: se avisa, no se oculta. */
  precioIrregular: boolean;
};

const TIPOS = /^(BLULORY|MOTORCYRCLE|MOTOCYRCLE|MOTORCYCLE|EBIKE|ELECTRIC|BIKE|SCOOTER|TRICICLO|LITIUM|GRAFENO|GRAFERNO)$/i;

const COLORES: Record<string, string> = {
  BLACK: "negro", WHITE: "blanco", GREEN: "verde", BLUE: "azul", GREY: "gris", GRAY: "gris",
  PINK: "rosa", RED: "rojo", BROWN: "marrón", SILVER: "plateado", YELLOW: "amarillo",
  ORANGE: "naranja", PURPLE: "púrpura", "LIGHT GREEN": "verde claro", "LIGHT GREY": "gris claro",
  "LIGHT GRAY": "gris claro", "DARK GRAY": "gris oscuro", "DARK GREY": "gris oscuro",
  "COASTAL GREY": "gris costa", "COASTAL GRAY": "gris costa",
};
const PALABRAS_COLOR = new Set(Object.keys(COLORES).flatMap((k) => k.split(" ")));

function esFicha(tok: string): boolean {
  return (
    /^\d+W$/i.test(tok) ||
    /^\d+V$/i.test(tok) ||
    /^-?\d+(\.\d+)?AH(\*\d)?$/i.test(tok) ||
    /^\d+V-?\d+AH$/i.test(tok) ||
    /^\d+-\d+AH$/i.test(tok) ||
    /^\d+(INCH|'')$/i.test(tok) ||
    /^\d+\.\d+AH$/i.test(tok) ||
    /^-$/.test(tok)
  );
}

function colorDe(tok: string): string | null {
  const t = tok.toUpperCase();
  if (COLORES[t]) return COLORES[t]!;
  if (t.includes("/")) {
    const partes = t.split("/").map((p) => COLORES[p]);
    if (partes.every(Boolean)) return partes.join("/");
  }
  return null;
}

/** Potencia (W) y batería («60 V 20 Ah») leídas del nombre, para la ficha. */
function fichaDe(nombre: string): { potenciaW: number | null; bateria: string | null } {
  const w = /(\d+)\s*W\b/i.exec(nombre);
  const v = /(\d+)\s*V\b/i.exec(nombre);
  const ah = /(\d+(?:\.\d+)?)\s*AH(\*2)?/i.exec(nombre);
  const bateria = v && ah ? `${v[1]} V ${ah[1]!.replace(".", ",")} Ah${ah[2] ? " ×2" : ""}` : null;
  return { potenciaW: w ? Number(w[1]) : null, bateria };
}

/** «BLULORY MOTORCYRCLE U2 PRO BLACK 1000W 60V 20AH GRAFENO» → { familia: «U2 PRO», color: «negro» } */
export function familiaYColor(producto: string): { familia: string; color: string | null } {
  const limpio = producto.replace(/\s+/g, " ").trim();
  const tokens = limpio.split(" ");
  const resto: string[] = [];
  let color: string | null = null;
  // Colores compuestos de dos palabras («LIGHT GREEN», «COASTAL GREY»).
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const dos = tokens[i + 1] ? `${tok} ${tokens[i + 1]}`.toUpperCase() : "";
    if (dos && COLORES[dos]) {
      color = COLORES[dos]!;
      i++;
      continue;
    }
    const c = colorDe(tok);
    if (c) {
      color = color ?? c;
      continue;
    }
    if (TIPOS.test(tok) || esFicha(tok)) continue;
    if (PALABRAS_COLOR.has(tok.toUpperCase())) continue;
    resto.push(tok);
  }
  let familia = resto.join(" ").replace(/\s+/g, " ").trim();
  familia = familia.replace(/\bWITH GUARDS\b/i, "(GUARDS)").replace(/\bWITH\b/i, "").replace(/\s+/g, " ").trim();
  // Los nombres de Xiaomi y accesorios no tienen marca Blulory: se quedan enteros.
  return { familia: familia || limpio, color };
}

function grupoDe(seccion: string, producto: string): "motos" | "bicis" {
  const s = `${seccion} ${producto}`.toUpperCase();
  if (/EBIKE|ELECTRIC BIKE|BICI|SCOOTER|BATERIA DE LITIO PARA SERIE/.test(s)) return "bicis";
  return "motos";
}

function etiquetasDe(seccion: string): string[] {
  const s = seccion.toUpperCase();
  const out: string[] = [];
  if (/PROMO/.test(s)) out.push("promoción");
  if (/ULTIMAS|ÚLTIMAS/.test(s)) out.push("últimas unidades");
  return out;
}

export function agruparModelos(filas: FilaDeProducto[]): Modelo[] {
  const porClave = new Map<string, Modelo>();
  for (const f of filas) {
    const { familia, color } = familiaYColor(f.producto);
    const clave = familia.toUpperCase();
    const { potenciaW, bateria } = fichaDe(f.producto);
    let m = porClave.get(clave);
    if (!m) {
      m = {
        clave,
        nombre: nombreBonito(familia),
        grupo: grupoDe(f.seccion, f.producto),
        seccion: f.seccion,
        potenciaW,
        bateria,
        colores: [],
        stock: 0,
        finalUsd: f.finalUsd,
        mayoristaUsd: f.mayoristaUsd,
        etiquetas: etiquetasDe(f.seccion),
        precioIrregular: false,
      };
      porClave.set(clave, m);
    } else {
      if (f.finalUsd !== null && m.finalUsd !== null && f.finalUsd !== m.finalUsd) m.precioIrregular = true;
      if (f.mayoristaUsd !== null && m.mayoristaUsd !== null && f.mayoristaUsd !== m.mayoristaUsd) m.precioIrregular = true;
      m.finalUsd = m.finalUsd ?? f.finalUsd;
      m.mayoristaUsd = m.mayoristaUsd ?? f.mayoristaUsd;
      m.potenciaW = m.potenciaW ?? potenciaW;
      m.bateria = m.bateria ?? bateria;
    }
    if (color && !m.colores.includes(color)) m.colores.push(color);
    m.stock += f.stock ?? 0;
  }
  return [...porClave.values()];
}

/** «X2 PRO» → «X2 Pro»; «DALLAS (GUARDS)» → «Dallas con protectores»; siglas quedan. */
function nombreBonito(familia: string): string {
  const palabras = familia
    .replace(/\(GUARDS\)/i, "con protectores")
    .split(" ")
    .map((w) => {
      if (/^[A-Z]{1,2}\d+[A-Z]*$/.test(w) || /^\d/.test(w)) return w; // U2, N95C, 14INCH
      if (/^(PRO|MAX|MINI|PLUS|LITE|ULTRA|ESSENTIAL)$/i.test(w)) return w[0]! + w.slice(1).toLowerCase();
      if (/^(CON|PROTECTORES|DE|PARA|SERIE|LITIO)$/i.test(w)) return w.toLowerCase();
      if (/^BATERIA$/i.test(w)) return "Batería";
      return w.length <= 2 ? w : w[0]! + w.slice(1).toLowerCase();
    });
  return palabras.join(" ");
}

/** Nota de stock para el bloque, sin el número. */
export function notaDeStock(m: Modelo): string | null {
  if (m.etiquetas.includes("últimas unidades")) return "Últimas unidades.";
  if (m.stock <= 3) return "Pocas unidades.";
  if (m.stock >= 80) return "Mucho stock.";
  return null;
}
