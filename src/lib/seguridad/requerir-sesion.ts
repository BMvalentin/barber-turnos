import { auth } from "@/auth";
import type { Session } from "next-auth";
import { cache } from "react";
import { esRolComercial } from "@/types/usuario";

/**
 * Devuelve la sesión si hay un usuario autenticado, o null si no.
 * No lanza: todas las acciones pueden manejar el null con un error "No autorizado".
 */
export const requerirSesion = cache(async (): Promise<Session | null> => {
  try {
    const session = await auth();
    if (!session?.user?.id || !esRolComercial(session.user.role)) return null;
    return session;
  } catch {
    return null;
  }
});
