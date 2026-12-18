"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  etiquetaDeMes,
  grillaDelMes,
  mesDe,
  mesesConTurnos,
  type DiaConHorarios,
} from "@/lib/bookings/agendar-publico";
import { agendarAction, type EstadoDeAgenda } from "./actions";

/**
 * 170 — Los tres pasos que tenía el pop-up anterior, en el mismo orden:
 * advertencia, calendario, datos. Y la confirmación al final.
 *
 * **Por qué la advertencia va primero y no al lado del botón de enviar.** El
 * colegio no puede hacer la entrevista si el alumno postulante no vino, y para
 * entonces ya hay dos personas esperando y un turno quemado. Que sea lo
 * primero que se lee, y que no se pueda avanzar sin marcarla, es el punto de
 * toda la pantalla.
 *
 * La casilla se vuelve a comprobar en el servidor: lo que decide el navegador
 * no decide nada.
 */

const GRADOS = [
  "Maternal",
  "Pre Jardín",
  "Jardín",
  "Preescolar",
  "1.º Grado",
  "2.º Grado",
  "3.º Grado",
  "4.º Grado",
  "5.º Grado",
  "6.º Grado",
  "7.º Grado",
  "8.º Grado",
  "9.º Grado",
];

const PLANES = ["Plan Standard", "Plan Full", "Todavía no sé"];

const inicial: EstadoDeAgenda = { paso: "formulario", error: null };

export function AgendarForm({ dias }: { dias: DiaConHorarios[] }) {
  const [estado, action, pending] = useActionState(agendarAction, inicial);
  const [acepto, setAcepto] = useState(false);
  const casilla = useRef<HTMLInputElement>(null);

  /**
   * Un clic hecho ANTES de que la página termine de cargar no llega a React:
   * el navegador marca la casilla y el manejador todavía no existe, así que
   * quedaba marcada con el calendario apagado. En el celular, con la red
   * lenta, es lo que pasa casi siempre: la persona toca lo primero que ve.
   *
   * Al montar se lee el estado REAL de la casilla y se adopta.
   */
  useEffect(() => {
    if (casilla.current?.checked) setAcepto(true);
  }, []);
  const [elegido, setElegido] = useState<string | null>(null);
  const [diaAbierto, setDiaAbierto] = useState<string | null>(dias[0]?.dia ?? null);
  const [mes, setMes] = useState<string>(dias[0] ? mesDe(dias[0].dia) : "");

  // Si el hueco se ocupó mientras completaba, el servidor devuelve la lista
  // nueva: se usa esa, no la que se pintó al cargar la página.
  const disponibles = estado.paso === "formulario" && estado.dias ? estado.dias : dias;

  if (estado.paso === "listo") {
    return (
      <div
        data-testid="agendar-ok"
        className="rounded-lg border bg-popover p-6 text-center"
      >
        <h2 className="text-lg font-bold">Tu entrevista quedó agendada</h2>
        <p className="mt-2 text-[15px]">{estado.cuando}</p>
        <p className="mt-4 text-sm text-text-3">
          Te esperamos junto con el alumno postulante. Vas a recibir un
          recordatorio una hora antes.
        </p>
      </div>
    );
  }

  if (disponibles.length === 0) {
    return (
      <div className="rounded-lg border bg-popover p-6 text-center">
        <h2 className="text-lg font-bold">No hay horarios disponibles</h2>
        <p className="mt-2 text-sm text-text-3">
          Por ahora no quedan turnos para entrevistas. Escribinos por WhatsApp y
          te avisamos apenas se abran nuevos.
        </p>
      </div>
    );
  }

  const dia = disponibles.find((d) => d.dia === diaAbierto) ?? disponibles[0]!;
  const conTurnos = new Set(disponibles.map((d) => d.dia));
  const meses = mesesConTurnos(disponibles);
  const mesActual = mes && meses.includes(mes) ? mes : (meses[0] ?? mesDe(dia.dia));
  const indiceDeMes = meses.indexOf(mesActual);

  /** Solo entre meses QUE TIENEN turnos: pasar por meses vacíos es ruido. */
  function irAlMes(dir: 1 | -1) {
    const siguiente = meses[indiceDeMes + dir];
    if (siguiente) setMes(siguiente);
  }

  return (
    <form action={action} className="space-y-6">
      {/* Paso 1 — la advertencia */}
      <section className="rounded-lg border-l-4 border-l-warning bg-warning-soft p-4">
        <h2 className="text-[15px] font-bold">
          Es obligatoria la presencia del alumno postulante
        </h2>
        <p className="mt-1 text-sm">
          No podemos realizar la entrevista si el alumno no se encuentra
          presente. Asisten el padre, la madre o el encargado junto con él.
        </p>
        <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
          <input
            ref={casilla}
            type="checkbox"
            name="confirmaPresencia"
            // Sin control de React a propósito: así un clic temprano no se
            // pierde. El estado lo sigue el `onChange` y, al montar, el efecto.
            defaultChecked={false}
            onChange={(e) => setAcepto(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            He leído y confirmo que asistiré a la entrevista acompañado/a del
            alumno postulante.
          </span>
        </label>
      </section>

      {/* Paso 2 — el calendario del mes, como el de Calendly o Go High Level:
          la familia no pregunta «¿qué horarios hay?» sino «¿cuándo puedo ir?»,
          y eso se contesta viendo el mes entero. La primera versión fue una
          tira de días y se arrastraba: con tres días por semana durante seis
          semanas son veinticuatro, y la forma del mes no se veía. */}
      <section inert={!acepto} className={acepto ? "" : "opacity-40"}>
        <h2 className="mb-3 text-[15px] font-bold">Elegí el día y la hora</h2>

        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_200px]">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                aria-label="Mes anterior"
                disabled={indiceDeMes <= 0}
                onClick={() => irAlMes(-1)}
                className="rounded-md border px-2 py-1 text-sm disabled:opacity-30"
              >
                ‹
              </button>
              <span className="text-sm font-medium">{etiquetaDeMes(mesActual)}</span>
              <button
                type="button"
                aria-label="Mes siguiente"
                disabled={indiceDeMes >= meses.length - 1}
                onClick={() => irAlMes(1)}
                className="rounded-md border px-2 py-1 text-sm disabled:opacity-30"
              >
                ›
              </button>
            </div>

            <table className="w-full table-fixed border-separate border-spacing-1 text-center text-sm">
              <thead>
                <tr className="text-xs text-text-3">
                  {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
                    <th key={i} scope="col" className="font-normal">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grillaDelMes(mesActual).map((fila, i) => (
                  <tr key={i}>
                    {fila.map((celda, j) => {
                      const libre = celda ? conTurnos.has(celda) : false;
                      return (
                        <td key={j}>
                          {celda && (
                            <button
                              type="button"
                              disabled={!libre}
                              aria-current={celda === dia.dia ? "date" : undefined}
                              onClick={() => {
                                setDiaAbierto(celda);
                                setElegido(null);
                              }}
                              className={`aspect-square w-full rounded-full text-sm tabular-nums ${
                                celda === dia.dia
                                  ? "bg-brand font-semibold text-white"
                                  : libre
                                    ? "bg-brand-soft font-medium hover:brightness-95"
                                    : "text-text-3 opacity-40"
                              }`}
                            >
                              {Number(celda.slice(-2))}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">{dia.etiqueta}</p>
            <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-1">
              {dia.horarios.map((h) => (
                <button
                  key={h.startUtc}
                  type="button"
                  onClick={() => setElegido(h.startUtc)}
                  className={`rounded-md border px-2 py-2 text-sm tabular-nums ${
                    elegido === h.startUtc
                      ? "border-brand bg-brand-soft font-medium"
                      : ""
                  }`}
                >
                  {h.hora}
                </button>
              ))}
            </div>
          </div>
        </div>
        <input type="hidden" name="startUtc" value={elegido ?? ""} />
      </section>

      {/* Paso 3 — los datos */}
      <section inert={!elegido} className={elegido ? "space-y-3" : "space-y-3 opacity-40"}>
        <h2 className="text-[15px] font-bold">Tus datos</h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre</Label>
            <Input id="nombre" name="nombre" maxLength={120} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apellido">Apellido</Label>
            <Input id="apellido" name="apellido" maxLength={120} required />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="telefono">Teléfono</Label>
          <Input id="telefono" name="telefono" placeholder="595 981 123456" required />
          <p className="text-xs text-text-3">
            Con el código del país (595 en Paraguay).
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="alumno">Nombre del alumno postulante</Label>
          <Input id="alumno" name="alumno" maxLength={120} required />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="grado">Grado o curso al que ingresaría</Label>
            <select
              id="grado"
              name="grado"
              required
              defaultValue=""
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-soft"
            >
              <option value="" disabled>
                Elegí uno
              </option>
              {GRADOS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan">Plan de interés</Label>
            <select
              id="plan"
              name="plan"
              required
              defaultValue=""
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-soft"
            >
              <option value="" disabled>
                Elegí uno
              </option>
              {PLANES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {estado.paso === "formulario" && estado.error && (
        <p role="alert" className="text-sm text-danger-text">
          {estado.error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending || !acepto || !elegido}>
        {pending ? "Agendando…" : "Agendar mi entrevista"}
      </Button>
    </form>
  );
}
