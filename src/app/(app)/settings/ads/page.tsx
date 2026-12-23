import { notFound } from "next/navigation";
import { AdsClient } from "@/components/settings/ads-client";
import { InversionSection } from "@/components/settings/inversion-section";
import { atribucionEnabled } from "@/server/attribution/flag";

export const dynamic = "force-dynamic";

export default function AdsSettingsPage() {
  // Sin la bandera esta pantalla no existe en esta instancia.
  if (!atribucionEnabled()) notFound();
  return (
    <div className="space-y-6">
      <AdsClient />
      {/* 174 — La inversión vive acá, junto a lo demás de pauta. */}
      <InversionSection />
    </div>
  );
}
