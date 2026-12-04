import { auth } from "@/auth";
import type { Session } from "next-auth";
import { cache } from "react";
import { esRolComercial } from "@/types/usuario";

/**
 * Devuelve la sesión si hay un usuario autenticado, o null si no.
 * No lanza: todas las acciones pueden manejar el null con un error "No autorizado".
 */
export const obtenerSesionAutenticada = cache(async (): Promise<Session | null> => {
  try {
    const session = await auth();
    if (!session?.user?.id) return null;
    return session;
  } catch {
    return null;
  }
});

export const requerirSesion = cache(async (): Promise<Session | null> => {
  const sesion = await obtenerSesionAutenticada();
  return sesion && esRolComercial(sesion.user.role) ? sesion : null;
});
