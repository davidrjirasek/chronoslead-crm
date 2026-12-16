import { inflateRawSync } from "node:zlib";

/**
 * 167 — Lector mínimo de `.xlsx`, sin dependencias.
 *
 * Un `.xlsx` es un ZIP con XML adentro. Lo único que este producto necesita
 * es la primera hoja como una grilla de celdas (texto o número). SheetJS pesa
 * 7,5 MB y su versión de npm quedó sin mantenimiento; exceljs 22 MB. Un lector
 * que solo entiende lo que usamos es más chico que cualquiera de los dos y no
 * trae superficie de ataque ajena (Principio II).
 *
 * Lo que entiende, y nada más:
 *  - ZIP con métodos `stored` (0) y `deflate` (8), leído por el directorio
 *    central (que es la única verdad en un ZIP: las cabeceras locales pueden
 *    mentir sobre tamaños).
 *  - `xl/workbook.xml` + `xl/_rels/workbook.xml.rels` para encontrar la
 *    PRIMERA hoja (los Excel de Blulory traen cinco; la primera es la lista).
 *  - `xl/sharedStrings.xml` con texto plano y con runs enriquecidos (`<r><t>`).
 *  - Celdas `t="s"` (índice a strings), `t="inlineStr"`, `t="str"` (fórmula
 *    con texto) y numéricas; de una fórmula se toma el valor cacheado `<v>`.
 *
 * Lo que no entiende lo rechaza con `XlsxError` y un motivo legible, para
 * que la pantalla diga qué pasó en vez de guardar basura.
 */

export class XlsxError extends Error {
  constructor(
    public readonly code: "no_es_zip" | "sin_hoja" | "comprimido_raro" | "roto",
    message: string
  ) {
    super(message);
  }
}

export type Celda = string | number | null;

type Entrada = { nombre: string; metodo: number; compSize: number; offset: number };

/** Lee el directorio central del ZIP: nombre → dónde están sus bytes. */
function entradasDelZip(buf: Buffer): Map<string, Entrada> {
  // End of central directory: firma 0x06054b50, buscada desde el final.
  const EOCD = 0x06054b50;
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new XlsxError("no_es_zip", "El archivo no es un .xlsx (no es un ZIP válido)");
  const total = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Entrada>();
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new XlsxError("roto", "El ZIP está dañado");
    const metodo = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const offset = buf.readUInt32LE(p + 42);
    const nombre = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    out.set(nombre, { nombre, metodo, compSize, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function leerEntrada(buf: Buffer, e: Entrada): Buffer {
  // Cabecera local: 30 bytes fijos + nombre + extra (los de la local, no los del central).
  const p = e.offset;
  if (buf.readUInt32LE(p) !== 0x04034b50) throw new XlsxError("roto", "El ZIP está dañado");
  const nameLen = buf.readUInt16LE(p + 26);
  const extraLen = buf.readUInt16LE(p + 28);
  const inicio = p + 30 + nameLen + extraLen;
  const datos = buf.subarray(inicio, inicio + e.compSize);
  if (e.metodo === 0) return Buffer.from(datos);
  if (e.metodo === 8) return inflateRawSync(datos);
  throw new XlsxError("comprimido_raro", `El ZIP usa una compresión que no se entiende (${e.metodo})`);
}

function xmlDeZip(buf: Buffer, entradas: Map<string, Entrada>, nombre: string): string | null {
  const e = entradas.get(nombre);
  return e ? leerEntrada(buf, e).toString("utf8") : null;
}

function desescapar(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&");
}

/** Todos los `<t>` de un `<si>`: un string plano o la suma de sus runs. */
function textoDeSi(si: string): string {
  const partes: string[] = [];
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(si))) partes.push(desescapar(m[1] ?? ""));
  return partes.join("");
}

function stringsCompartidos(xml: string | null): string[] {
  if (!xml) return [];
  const out: string[] = [];
  const re = /<si>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(textoDeSi(m[1] ?? ""));
  return out;
}

/** `xl/worksheets/sheet1.xml`, resuelto por el workbook y sus rels. */
function rutaDePrimeraHoja(buf: Buffer, entradas: Map<string, Entrada>): string {
  const wb = xmlDeZip(buf, entradas, "xl/workbook.xml");
  const rels = xmlDeZip(buf, entradas, "xl/_rels/workbook.xml.rels");
  if (wb && rels) {
    const sheet = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb);
    const rid = sheet?.[1];
    if (rid) {
      const rel = new RegExp(`<Relationship\\b[^>]*\\bId="${rid}"[^>]*\\bTarget="([^"]+)"`).exec(rels)
        ?? new RegExp(`<Relationship\\b[^>]*\\bTarget="([^"]+)"[^>]*\\bId="${rid}"`).exec(rels);
      const target = rel?.[1];
      if (target) return target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
    }
  }
  if (entradas.has("xl/worksheets/sheet1.xml")) return "xl/worksheets/sheet1.xml";
  throw new XlsxError("sin_hoja", "El archivo no tiene ninguna hoja de cálculo");
}

/** `A`→0, `Z`→25, `AA`→26. */
function indiceDeColumna(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * La primera hoja como filas de celdas. Las filas y columnas vacías quedan
 * como `null`, en su lugar, para que las posiciones fijas del formato de
 * Blulory sigan valiendo.
 */
export function leerPrimeraHoja(buf: Buffer): Celda[][] {
  const entradas = entradasDelZip(buf);
  const strings = stringsCompartidos(xmlDeZip(buf, entradas, "xl/sharedStrings.xml"));
  const hoja = xmlDeZip(buf, entradas, rutaDePrimeraHoja(buf, entradas));
  if (!hoja) throw new XlsxError("sin_hoja", "El archivo no tiene ninguna hoja de cálculo");

  const filas: Celda[][] = [];
  const reRow = /<row\b[^>]*?(?:\br="(\d+)")?[^>]*>([\s\S]*?)<\/row>/g;
  const reCell = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let r: RegExpExecArray | null;
  while ((r = reRow.exec(hoja))) {
    const numFila = r[1] ? Number(r[1]) - 1 : filas.length;
    const fila: Celda[] = [];
    let c: RegExpExecArray | null;
    const cuerpo = r[2] ?? "";
    while ((c = reCell.exec(cuerpo))) {
      const attrs = c[1] ?? "";
      const inner = c[2] ?? "";
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs)?.[1];
      if (!ref) continue;
      const col = indiceDeColumna(ref);
      const tipo = /\bt="([^"]+)"/.exec(attrs)?.[1];
      let valor: Celda = null;
      if (tipo === "s") {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        valor = v === undefined ? null : (strings[Number(v)] ?? null);
      } else if (tipo === "inlineStr") {
        valor = textoDeSi(inner);
      } else if (tipo === "str" || tipo === "e") {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        valor = v === undefined ? null : desescapar(v);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        if (v !== undefined && v !== "") {
          const n = Number(v);
          valor = Number.isFinite(n) ? n : desescapar(v);
        }
      }
      if (typeof valor === "string") {
        valor = valor.trim();
        if (valor === "") valor = null;
      }
      while (fila.length < col) fila.push(null);
      fila[col] = valor;
    }
    while (filas.length < numFila) filas.push([]);
    filas[numFila] = fila;
  }
  return filas;
}
