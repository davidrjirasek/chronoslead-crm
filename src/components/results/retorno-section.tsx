"use client";

import { formatMoneyCents } from "@/lib/money";
import type { RetornoDto } from "@/lib/analytics";
import { Section } from "./section";
import { StatCard } from "./stat-card";

/**
 * 174 — Invertido contra ganado.
 *
 * El dueño, el 23-dic-2026: «lo que más le importa a los empresarios es cuánta
 * plata invirtió y cuánta plata ganó». Va ARRIBA de todo porque es la pregunta
 * con la que se entra a esta pantalla.
 *
 * Y la otra mitad del pedido, que es la que da confianza: con inversión sin
 * cargar o ventas sin monto, **el retorno no se muestra como un dato**. Se
 * muestra el hueco y qué falta para taparlo. Un retorno calculado sobre datos
 * incompletos es peor que ninguno — con ese número se decide dónde poner
 * plata.
 */

const QUE_FALTA: Record<RetornoDto["falta"][number], string> = {
  inversion: "cargar cuánto se invirtió, en Ajustes → Anuncios",
  montos: "ponerle monto a las ventas que no lo tienen",
  moneda: "hay inversión en otra moneda y no se puede sumar",
};

export function RetornoSection({
  retorno,
  currency,
}: {
  retorno: RetornoDto;
  currency: string;
}) {
  const { invertidoCents, ganadoCents, veces, falta } = retorno;

  return (
    <Section
      title="Invertido y ganado"
      hint="Lo que se puso en pauta y lo que volvió, en este periodo."
      hasData
      loading={false}
    >
      <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
        <StatCard
          label="Invertido"
          value={
            retorno.cargas === 0
              ? "—"
              : (formatMoneyCents(invertidoCents, currency) ?? "—")
          }
          hint={
            retorno.cargas === 0
              ? "sin cargar"
              : retorno.cargas === 1
                ? "1 carga en este periodo"
                : `${retorno.cargas} cargas en este periodo`
          }
        />
        <StatCard
          label="Ganado"
          value={formatMoneyCents(ganadoCents, currency) ?? "—"}
          hint={
            retorno.ventasSinMonto > 0
              ? `${retorno.ventasSinMonto} venta${retorno.ventasSinMonto === 1 ? "" : "s"} sin monto`
              : "de las ventas del periodo"
          }
        />
        <StatCard
          label="Retorno"
          value={veces === null ? "—" : `${veces.toFixed(1)}×`}
          hint={
            veces === null
              ? "faltan datos"
              : "por cada peso puesto en pauta"
          }
        />
      </div>

      {falta.length > 0 && (
        <p className="mx-4 mb-4 rounded-md sm:mx-5 sm:mb-5 border border-warning-soft bg-warning-tint p-3 text-sm text-warning-text">
          <strong>El retorno no se puede calcular todavía.</strong> Para que sea
          un número y no una estimación falta {falta.map((f) => QUE_FALTA[f]).join("; ")}.
        </p>
      )}
    </Section>
  );
}
