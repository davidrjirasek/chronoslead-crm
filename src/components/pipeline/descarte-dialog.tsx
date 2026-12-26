"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * 175 — Desaguar los tratos que nunca arrancaron.
 *
 * Cerritos acumulaba 644 en la primera etapa, 635 sin que la familia volviera.
 * Eso rompe el embudo: «40 % pasan de Nuevo a En conversación» se calcula
 * sobre un denominador lleno de fantasmas y no sirve para comparar anuncios.
 *
 * **La primera vez lo confirma una persona, a propósito.** Son cientos de
 * tratos: si el criterio tuviera un error, un barrido silencioso borraría del
 * tablero gente que valía y nadie se enteraría hasta que faltara. Por eso se
 * ve la lista antes de apretar, y por eso cada fila dice si se le llegó a
 * escribir — descartar a alguien que nunca intentamos recuperar es tirar
 * plata por prolijidad.
 */

type Candidato = {
  leadId: string;
  contactId: string;
  name: string | null;
  dias: number;
  seLeEscribio: boolean;
};

export function DescarteDialog({
  onClose,
  onListo,
}: {
  onClose: () => void;
  onListo: () => void;
}) {
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(null);
  const [dias, setDias] = useState(30);
  const [destino, setDestino] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/leads/descarte").catch(() => null);
      if (!res?.ok) {
        setCandidatos([]);
        return;
      }
      const d = (await res.json()) as {
        candidatos: Candidato[];
        dias: number;
        destino: { name: string } | null;
      };
      setCandidatos(d.candidatos);
      setDias(d.dias);
      setDestino(d.destino?.name ?? null);
    })();
  }, []);

  async function confirmar() {
    if (!candidatos?.length) return;
    setTrabajando(true);
    const res = await fetch("/api/leads/descarte", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ leadIds: candidatos.map((c) => c.leadId) }),
    }).catch(() => null);
    setTrabajando(false);
    if (!res?.ok) {
      setResultado("No se pudo completar. No se movió nada.");
      return;
    }
    const r = (await res.json()) as {
      movidos: number;
      fallaron: number;
      yaNoCumplian: number;
    };
    setResultado(
      `Se movieron ${r.movidos}.` +
        (r.yaNoCumplian > 0
          ? ` ${r.yaNoCumplian} quedaron donde estaban porque contestaron mientras mirabas.`
          : "") +
        (r.fallaron > 0 ? ` ${r.fallaron} no se pudieron mover.` : "")
    );
    onListo();
  }

  const nunca = candidatos?.filter((c) => !c.seLeEscribio).length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="descarte-titulo"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-lg border bg-popover shadow-pop"
      >
        <div className="shrink-0 px-5 pb-4 pt-5">
          <h3 id="descarte-titulo" className="text-[16px] font-bold">
            Tratos que nunca arrancaron
          </h3>
          <p className="mt-1 text-sm text-text-3">
            Escribieron una sola vez, hace más de {dias} días, y siguen en la
            primera etapa. Pasan a <strong>{destino ?? "perdidos"}</strong> con
            el motivo «Nunca contestó», que los deja fuera de la tasa de cierre.
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5">
          {candidatos === null && (
            <p className="py-6 text-sm text-text-3">Buscando…</p>
          )}
          {candidatos?.length === 0 && (
            <p className="py-6 text-sm text-text-3">
              No hay ninguno. El tablero está limpio.
            </p>
          )}
          {candidatos && candidatos.length > 0 && (
            <>
              <p className="mb-2 text-sm">
                <strong>{candidatos.length}</strong>{" "}
                {candidatos.length === 1 ? "trato" : "tratos"}.
                {nunca > 0 && (
                  <span className="text-warning-text">
                    {" "}
                    A {nunca} nunca se les escribió para recuperarlos.
                  </span>
                )}
              </p>
              <ul className="divide-y rounded-md border text-sm">
                {candidatos.slice(0, 100).map((c) => (
                  <li
                    key={c.leadId}
                    className="flex items-center justify-between gap-2 px-3 py-1.5"
                  >
                    <span className="truncate">{c.name?.trim() || "Sin nombre"}</span>
                    <span className="shrink-0 text-xs text-text-3">
                      {c.dias} días
                      {c.seLeEscribio ? " · se le escribió" : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {candidatos.length > 100 && (
                <p className="mt-2 text-xs text-text-3">
                  Se listan los 100 más viejos; se mueven los {candidatos.length}.
                </p>
              )}
            </>
          )}
          {resultado && (
            <p role="status" className="py-3 text-sm font-medium">
              {resultado}
            </p>
          )}
        </div>

        <div className="shrink-0 border-t px-5 pb-5 pt-4">
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {resultado ? "Cerrar" : "Cancelar"}
            </Button>
            {!resultado && (
              <Button
                type="button"
                disabled={trabajando || !candidatos?.length}
                onClick={() => void confirmar()}
              >
                {trabajando
                  ? "Moviendo…"
                  : `Descartar ${candidatos?.length ?? 0}`}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
