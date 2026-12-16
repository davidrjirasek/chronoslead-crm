import { formatoGs, formatoUsd, precioEnGuaranies } from "./precios";
import { notaDeStock, type Modelo } from "./modelos";

/**
 * 167 — El texto que lee el agente, generado de la lista.
 *
 * Dos bloques: motos, y bicicletas con scooters. Mismo formato que los que se
 * cargaron a mano el 3 y el 15 de diciembre de 2026: un encabezado que dice
 * desde cuándo rige y cómo se calcula el guaraní, y por modelo los dos
 * precios en US$ con el guaraní entre paréntesis, los colores y la nota de
 * stock. Los modelos que dejaron de venir se listan como agotados, para que
 * el agente no los ofrezca ni los olvide.
 *
 * Una entrada de conocimiento admite 8.000 caracteres: si un bloque se pasa,
 * se parte por sección, nunca se trunca.
 */

export const TOPE_ENTRADA = 8000;

export type ParametrosDeBloque = {
  vigenteDesde: string; // «lunes 14 de diciembre de 2026»
  cotizacion: number;
  gastosUsd: number;
};

export type Bloque = { titulo: string; texto: string };

function precioLinea(m: Modelo, p: ParametrosDeBloque): string {
  const partes: string[] = [];
  if (m.finalUsd !== null) {
    partes.push(`${formatoUsd(m.finalUsd)} (${formatoGs(precioEnGuaranies(m.finalUsd, p.cotizacion, p.gastosUsd))})`);
  }
  if (m.mayoristaUsd !== null) {
    partes.push(`${formatoUsd(m.mayoristaUsd)} (${formatoGs(precioEnGuaranies(m.mayoristaUsd, p.cotizacion, p.gastosUsd))})`);
  }
  if (m.finalUsd !== null && m.mayoristaUsd === null) return `${partes[0]} (único precio)`;
  if (m.finalUsd === null && m.mayoristaUsd !== null) return `mayorista ${partes[0]}`;
  return partes.join(" / ");
}

function lineaDe(m: Modelo, p: ParametrosDeBloque): string {
  const ficha = [m.potenciaW ? `${m.potenciaW.toLocaleString("de-DE")} W` : null, m.bateria]
    .filter(Boolean)
    .join(", ");
  const colores = m.colores.length ? ` Colores: ${m.colores.join(", ")}.` : "";
  const notas = [notaDeStock(m), m.etiquetas.includes("promoción") ? "Precio promocional." : null,
    m.precioIrregular ? "Ojo: el precio varía según el color; el asesor confirma." : null]
    .filter(Boolean)
    .join(" ");
  return `- ${m.nombre}${ficha ? ` (${ficha})` : ""}: ${precioLinea(m, p)}.${colores}${notas ? ` ${notas}` : ""}`;
}

function encabezado(que: string, p: ParametrosDeBloque): string {
  return (
    `${que}. Lista de precios vigente desde el ${p.vigenteDesde}. ` +
    `Formato por modelo: precio para cliente final / precio mayorista (desde 5 unidades), ` +
    `cada uno en US$ de lista y, entre paréntesis, el precio final en guaraníes que se le dice al cliente ` +
    `(ya incluye los ${p.gastosUsd} dólares de gastos administrativos, la cotización de ${p.cotizacion.toLocaleString("de-DE")} ` +
    `y el redondeo hacia arriba a los 100.000). Los precios en guaraníes se dicen tal cual están escritos; no hacer cuentas.`
  );
}

/** Secciones en el orden del Excel; dentro de cada una, del más barato al más caro. */
function seccionesDe(modelos: Modelo[]): Map<string, Modelo[]> {
  const out = new Map<string, Modelo[]>();
  for (const m of modelos) {
    const k = m.seccion || "Otros";
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(m);
  }
  for (const lista of out.values()) {
    lista.sort((a, b) => (a.finalUsd ?? a.mayoristaUsd ?? 0) - (b.finalUsd ?? b.mayoristaUsd ?? 0));
  }
  return out;
}

function tituloDeSeccion(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (!t) return "Otros";
  return t[0]! + t.slice(1).toLowerCase();
}

/**
 * Reparte las líneas en entradas de hasta TOPE_ENTRADA caracteres. Cada
 * entrada arranca con la cabecera; una sección que se corta sigue en la
 * siguiente con su título y «(sigue)».
 */
function partir(titulo: string, cabecera: string, secciones: Array<{ titulo: string; lineas: string[] }>): Bloque[] {
  const bloques: Bloque[] = [];
  let actual = cabecera;
  let n = 1;
  const cerrar = () => {
    bloques.push({ titulo: n === 1 ? titulo : `${titulo} (${n})`, texto: actual });
    n++;
    actual = `${cabecera} (continuación ${n})`;
  };
  for (const sec of secciones) {
    let encabezado = `${sec.titulo}:`;
    for (const linea of sec.lineas) {
      const pieza = (encabezado ? "\n\n" + encabezado + "\n" : "\n") + linea;
      if ((actual + pieza).length > TOPE_ENTRADA && actual.length > cabecera.length + 40) {
        cerrar();
        encabezado = `${sec.titulo} (sigue):`;
        actual += "\n\n" + encabezado + "\n" + linea;
      } else {
        actual += pieza;
      }
      encabezado = "";
    }
  }
  if (actual.length > cabecera.length) bloques.push({ titulo: n === 1 ? titulo : `${titulo} (${n})`, texto: actual });
  return bloques;
}

export function generarBloques(
  modelos: Modelo[],
  agotados: Modelo[],
  p: ParametrosDeBloque
): Bloque[] {
  const out: Bloque[] = [];
  const grupos: Array<["motos" | "bicis", string, string]> = [
    ["motos", "Motos eléctricas Blulory", "Motos eléctricas"],
    ["bicis", "Bicicletas eléctricas y scooters", "Bicicletas eléctricas y scooters"],
  ];
  for (const [grupo, titulo, que] of grupos) {
    const propios = modelos.filter((m) => m.grupo === grupo);
    const fuera = agotados.filter((m) => m.grupo === grupo);
    if (propios.length === 0 && fuera.length === 0) continue;
    const secciones: Array<{ titulo: string; lineas: string[] }> = [];
    for (const [sec, lista] of seccionesDe(propios)) {
      secciones.push({ titulo: tituloDeSeccion(sec), lineas: lista.map((m) => lineaDe(m, p)) });
    }
    if (fuera.length) {
      secciones.push({
        titulo: "No figuran esta semana (agotados; no ofrecer, y si los piden decir que se consulta reposición con el equipo)",
        lineas: fuera.map((m) => `- ${m.nombre}`),
      });
    }
    out.push(...partir(titulo, encabezado(que, p), secciones));
  }
  return out;
}
