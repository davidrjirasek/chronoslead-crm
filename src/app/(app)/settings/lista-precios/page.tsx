import { notFound } from "next/navigation";
import { ListaPreciosClient } from "@/components/settings/lista-precios-client";
import { listaPreciosEnabled } from "@/server/lista-precios/flag";

export const dynamic = "force-dynamic";

/** 167 — Sin la bandera esta pantalla no existe en esta instancia. */
export default function ListaPreciosSettingsPage() {
  if (!listaPreciosEnabled()) notFound();
  return (
    <div className="max-w-3xl space-y-6">
      <ListaPreciosClient />
    </div>
  );
}
