"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BookingListItem } from "@/server/agenda/queries";

/**
 * 174 — Las entrevistas que ya pasaron y nadie cerró.
 *
 * El 23-dic-2026 Cerritos tenía 34 citas en 30 días y 24 sin desenlace: cero
 * realizadas, cero ausencias, asistencia incalculable. Marcarlas se podía
 * desde siempre —el cajón de la cita tiene los dos botones desde la 015— pero
 * había que cazarlas una por una en el calendario, y nadie lo hace 24 veces.
 *
 * Acá están todas juntas y se cierran desde la misma fila. La diferencia no es
 * estética: sin desenlace no hay asistencia, y sin asistencia no hay retorno
 * de la pauta aunque se cargue la inversión.
 *
 * Arranca PLEGADO y con el número a la vista. Desplegado de entrada taparía el
 * calendario, que es a lo que la gente viene.
 */
export function PendientesPanel({
  pendientes,
  onMarcar,
}: {
  pendientes: BookingListItem[];
  /** Devuelve true si se pudo; la fila sale de la lista sola. */
  onMarcar: (id: string, status: "realizada" | "no_show") => Promise<boolean>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [trabajando, setTrabajando] = useState<string | null>(null);

  if (pendientes.length === 0) return null;

  const n = pendientes.length;

  async function marcar(id: string, status: "realizada" | "no_show") {
    setTrabajando(id);
    await onMarcar(id, status);
    setTrabajando(null);
  }

  return (
    <section
      aria-label="Citas sin desenlace"
      className="border-b border-warning-soft bg-warning-tint px-4 py-3 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">
            {n === 1
              ? "1 cita ya pasó y no sabemos qué pasó"
              : `${n} citas ya pasaron y no sabemos qué pasó`}
          </p>
          <p className="text-xs text-warning-text">
            Marcá si asistieron o no. Sin eso no se puede medir la asistencia.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant={abierto ? "ghost" : "outline"}
          onClick={() => setAbierto(!abierto)}
        >
          {abierto ? "Ocultar" : "Revisarlas"}
        </Button>
      </div>

      {abierto && (
        <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {pendientes.map((b) => (
            <li
              key={b.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 rounded-md border bg-popover px-3 py-2",
                trabajando === b.id && "opacity-50"
              )}
            >
              <span className="min-w-0 text-sm">
                <span className="font-medium">
                  {b.contact?.name?.trim() || "Sin nombre"}
                </span>
                <span className="text-text-3">
                  {" · "}
                  {b.weekday} {b.date} a las {b.time}
                </span>
              </span>
              <span className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={trabajando !== null}
                  onClick={() => void marcar(b.id, "realizada")}
                >
                  Asistió
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={trabajando !== null}
                  onClick={() => void marcar(b.id, "no_show")}
                >
                  No asistió
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
