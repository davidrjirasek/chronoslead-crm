import { currentTenantOrg } from "@/server/tenant/current";
import { validarEnlace } from "@/server/platform/access-link";
import { ElegirContrasena } from "@/components/activar/elegir-contrasena";
import { EnlaceNoVale } from "@/components/activar/enlace-no-vale";

export const dynamic = "force-dynamic";

/**
 * 106 — Donde el cliente elige SU contraseña, la primera vez o tras perderla.
 *
 * 164 — Vale en las dos ediciones. En la de un solo negocio `currentTenantOrg()`
 * devuelve la única organización, y el enlace es la forma formal de entregar
 * una cuenta sin que la contraseña viaje por correo.
 *
 * Un enlace inventado, uno caducado y uno ya usado dan EXACTAMENTE la misma
 * pantalla: distinguirlos le diría a quien pruebe tokens al azar cuáles
 * existen.
 */
export default async function ActivarPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const org = await currentTenantOrg();
  if (!org) return <EnlaceNoVale />;

  const enlace = await validarEnlace(token, org.id);
  if (!enlace) return <EnlaceNoVale />;

  return (
    <ElegirContrasena
      token={token}
      motivo={enlace.motivo}
      correo={enlace.correo}
      nombreOrganizacion={enlace.nombreOrganizacion}
    />
  );
}
