import { notFound } from "next/navigation";
import { currentTenantOrg } from "@/server/tenant/current";
import { agendaEnabled } from "@/server/agenda/flag";
import { huecosDe } from "./actions";
import { AgendarForm } from "./agendar-form";

export const dynamic = "force-dynamic";

/**
 * 170 — La página que la familia abre desde la landing: sin login, en el
 * subdominio del cliente.
 *
 * La organización sale del HOST, como todo en este fork. Una dirección que no
 * corresponde a ninguna cuenta, una cuenta sin agenda o una suspendida no
 * muestran un formulario que no va a funcionar: muestran nada.
 */
export default async function AgendarPage() {
  const org = await currentTenantOrg();
  if (!org || !agendaEnabled() || org.estado.estado === "suspendida") notFound();

  const dias = await huecosDe(org.id);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Agendá tu entrevista
        </h1>
        {/* El nombre del CLIENTE, no el de la marca blanca. `getBranding`
            devuelve «ChronosLead» mientras el cliente no cargue el suyo, y una
            familia que entra por la landing del colegio no tiene por qué leer
            el nombre de nuestro producto. */}
        <p className="mt-2 text-sm text-text-3">{org.name}</p>
      </header>

      <AgendarForm dias={dias} />
    </main>
  );
}
