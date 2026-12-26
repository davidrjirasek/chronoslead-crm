import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getSessionOrNull } from "@/lib/auth/session";
import { normalizeThemePreference, THEME_COOKIE } from "@/lib/theme";
import { getBranding } from "@/server/branding";
import { AppShell } from "@/components/app-shell";
import { resolveCommit } from "@/lib/version";
import { agendaEnabled } from "@/server/agenda/flag";
import { enabledChannels } from "@/server/channels/enabled";
import { navKicker } from "@/lib/channels";
import { avisoIaDe } from "@/server/ai/aviso";
import { AvisoIaBanner } from "@/components/avisos/aviso-ia";
import { AvisoDeGraciaBanner } from "@/components/avisos/aviso-de-gracia";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getSessionOrNull();
  if (!session) redirect("/login");
  const branding = await getBranding(session.organizationId);
  const authSession = await getAuth().api.getSession({
    headers: await headers(),
  });
  const theme = normalizeThemePreference(
    (await cookies()).get(THEME_COOKIE)?.value
  );
  // El agente encendido y sin con qué pensar se ve desde fuera igual que un
  // bot roto. Se resuelve en el servidor y en el layout para que se vea desde
  // CUALQUIER pantalla, no solo desde el panel de un contacto (#85).
  const aviso = await avisoIaDe(session.organizationId);

  return (
    <AppShell
      branding={branding}
      userName={authSession?.user.name ?? "Usuario"}
      userEmail={authSession?.user.email ?? ""}
      role={session.role}
      theme={theme}
      // Se resuelve aquí, en el servidor: el cliente no ve `SOURCE_COMMIT`.
      // Baja con su procedencia, para que la insignia no presente como
      // verificado un commit que no salió del build (#50).
      commit={resolveCommit()}
      // 114 — El aviso de «commit sin verificar» es información de OPERADOR.
      // Para quien atiende clientes no significa nada: solo un triángulo de
      // advertencia en su CRM. El dato sigue disponible donde corresponde,
      // en `/api/health`. No se falsea `verified`: una insignia que miente
      // sobre qué código corre es peor que una fea (#50).
      //
      // 177 — Se apagaba solo en plataforma (`!isCloud()`), suponiendo que
      // una instancia de un solo negocio la mira el operador. Blulory
      // demostró lo contrario: la miran cinco vendedores y el dueño, que
      // leyó «sin verificar» como «sin commitear» y creyó que faltaba
      // desplegar (26-dic-2026). Apagada en todas partes.
      avisarCommitSinVerificar={false}
      // Qué módulos opcionales existen se decide en el servidor y baja por
      // prop, igual que los canales de la Bandeja. El nav es un componente de
      // cliente: no puede —ni debe— leer variables de entorno.
      agenda={agendaEnabled()}
      kicker={navKicker([...enabledChannels()])}
      aviso={
        <>
          <AvisoDeGraciaBanner estado={session.estado} />
          <AvisoIaBanner aviso={aviso} />
        </>
      }
    >
      {children}
    </AppShell>
  );
}
