import { moduloVisible } from "@/lib/modulos/consultas";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import DashboardPanel from "@/components/dashboard/DashboardPanel";
import { obtenerDestinoPostLogin } from "@/lib/seguridad/resolver-destino-post-login";
import { obtenerConfigCacheada } from "@/lib/obtener-config-cacheada";
import { obtenerDatosTransferencia } from "@/lib/pagos/obtener-datos-transferencia";
import { obtenerConfiguracionPush } from "@/lib/notificaciones/configuracion-push";
import { redirect } from "next/navigation";

type PropiedadesPaginaDashboard = {
  searchParams: Promise<{ redireccion?: string | string[]; tab?: string | string[]; desde?: string | string[] }>;
};

export default async function DashboardPage({ searchParams }: PropiedadesPaginaDashboard) {
  const [session, parametros] = await Promise.all([requerirSesion(), searchParams]);

  if (!session) return null; // El middleware ya protege, pero TypeScript lo agradece

  // Al volver de un inicio de sesión, resolver el destino con datos persistidos.
  // Si falta el teléfono, `obtenerDestinoPostLogin` devuelve null y se renderiza
  // el panel (modal de teléfono), por lo que no hay bucle de redirección.
  if (parametros.redireccion === "post-login") {
    const destino = await obtenerDestinoPostLogin(session.user.id);
    if (destino) redirect(destino);
  }

  const [config, reservas, cobros] = await Promise.all([obtenerConfigCacheada(), moduloVisible("RESERVAS_ONLINE"), moduloVisible("COBROS_ONLINE")]);

  const initialTab = parametros.tab === "turnos" ? "turnos" : "perfil";

  return (
    <DashboardPanel
      nuevasReservas={reservas}
      user={session.user}
      session={session}
      initialTab={initialTab}
      actualizarTurnosAlEntrar={initialTab === "turnos" && parametros.desde === "aviso"}
      clavePublicaPush={obtenerConfiguracionPush()?.publicKey}
      datosPago={{
        whatsappPhone: config?.whatsapp ?? "",
        datosTransferencia: obtenerDatosTransferencia(cobros ? config : null),
        mostrarAvisoSeniaPendiente: cobros && (config?.mostrarAvisoSeniaPendiente ?? true),
      }}
    />
  );
}
