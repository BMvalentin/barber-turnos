import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { esRolComercial, type RolUsuario } from "@/types/usuario";
import { requerirSesion } from "./requerir-sesion";

/* Destinos de navegación post-login según el estado persistido del perfil. */
const RUTA_HOME = "/";
const RUTA_PANEL = "/admin";

/**
 * Única fuente de verdad sobre qué datos del perfil se exigen. Hoy sólo el
 * teléfono: es lo que el modal de `/dashboard` aplica,
 * y `name` no está validado en servidor (el esquema acepta cadena vacía).
 */
export function tienePerfilCompleto(
  usuario: { telefono?: string | null } | null | undefined,
): boolean {
  return Boolean(usuario?.telefono?.trim());
}

/* Panel de destino de un perfil completo según el rol. */
export function destinoSegunRol(rol: RolUsuario): string {
  return rol === "ADMIN" || rol === "EMPLEADO" ? RUTA_PANEL : RUTA_HOME;
}

/** Resuelve el ingreso de quien visita un formulario con una sesión todavía vigente. */
export async function redirigirSesionIniciada() {
  const sesion = await requerirSesion();
  if (!sesion) return;
  if (!tienePerfilCompleto(sesion.user)) redirect("/dashboard");

  const destino = destinoSegunRol(sesion.user.role);
  redirect(destino === RUTA_HOME ? "/dashboard?redireccion=post-login" : destino);
}

/**
 * Resuelve el destino post-login con datos persistidos en BD (fuente de
 * verdad, no la sesión JWT). Devuelve `null` cuando falta el teléfono: el
 * usuario debe permanecer en `/dashboard`, sin importar su rol.
 */
export async function obtenerDestinoPostLogin(
  userId: string,
): Promise<string | null> {
  const usuario = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, telefono: true },
  });
  if (!usuario || !esRolComercial(usuario.role)) return null;
  return tienePerfilCompleto(usuario) ? destinoSegunRol(usuario.role) : null;
}
