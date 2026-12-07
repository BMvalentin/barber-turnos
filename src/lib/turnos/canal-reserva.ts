import { requerirPanel } from "@/lib/seguridad/requerir-admin";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";

export function idBloqueoReserva(sessionId: unknown, manual: boolean): string | null {
  if (typeof sessionId !== "string" || !/^[\w-]{1,180}$/.test(sessionId)) return null;
  return manual ? `manual:${sessionId}` : sessionId;
}

export async function autorizarCanalReserva(manual: boolean, barberoId?: string) {
  if (manual === false) {
    const sesion = await requerirSesion();
    return sesion ? { sesion } : null;
  }
  if (manual !== true) return null;
  const panel = await requerirPanel();
  if (!panel || (barberoId && panel.rol === "EMPLEADO" && panel.barberoId !== barberoId)) return null;
  return { sesion: panel.session, barberoPropio: panel.rol === "EMPLEADO" ? panel.barberoId ?? "" : undefined };
}
