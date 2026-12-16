import type { Modelo } from "./modelos";

/**
 * 167 — Qué cambia entre la lista vigente y la nueva.
 *
 * Es lo que la pantalla muestra ANTES de aplicar: altas, bajas y cambios de
 * precio por modelo. Un Excel equivocado —el de otra sucursal, el del mes
 * pasado— se nota acá y no en la boca del agente.
 */

export type Cambio = {
  clave: string;
  nombre: string;
  antes: { finalUsd: number | null; mayoristaUsd: number | null };
  ahora: { finalUsd: number | null; mayoristaUsd: number | null };
};

export type Diferencias = {
  total: number;
  altas: Modelo[];
  bajas: Modelo[];
  cambios: Cambio[];
  /** Hubo lista vigente contra la que comparar. */
  conVigente: boolean;
};

export function diferencias(vigente: Modelo[] | null, nueva: Modelo[]): Diferencias {
  const antes = new Map((vigente ?? []).map((m) => [m.clave, m]));
  const ahora = new Map(nueva.map((m) => [m.clave, m]));
  const altas: Modelo[] = [];
  const cambios: Cambio[] = [];
  for (const m of nueva) {
    const v = antes.get(m.clave);
    if (!v) {
      if (vigente) altas.push(m);
      continue;
    }
    if (v.finalUsd !== m.finalUsd || v.mayoristaUsd !== m.mayoristaUsd) {
      cambios.push({
        clave: m.clave,
        nombre: m.nombre,
        antes: { finalUsd: v.finalUsd, mayoristaUsd: v.mayoristaUsd },
        ahora: { finalUsd: m.finalUsd, mayoristaUsd: m.mayoristaUsd },
      });
    }
  }
  const bajas = (vigente ?? []).filter((v) => !ahora.has(v.clave));
  return { total: nueva.length, altas, bajas, cambios, conVigente: vigente !== null };
}
