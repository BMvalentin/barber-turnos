import { prisma } from "@/lib/prisma";
import { asegurarPerfilBarbero } from "@/lib/barberos/asegurar-perfil-barbero";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import type { Session } from "next-auth";
import type { RolPanel } from "@/types/usuario";
import { cache } from "react";

export type ContextoPanel = {
  session: Session;
  rol: RolPanel;
  barberoId: string | null;
};

/**
 * Devuelve el contexto administrativo vigente en BD. El rol del JWT solo se
 * usa para identificar la sesión; nunca se usa como autorización definitiva.
 * Comparte la consulta entre layout y página durante un mismo render.
 */
export const requerirPanel = cache(async (): Promise<ContextoPanel | null> => {
  const session = await requerirSesion();
  if (!session) return null;

  const usuario = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, barbero: { select: { id: true } } },
  });
  if (usuario?.role !== "ADMIN" && usuario?.role !== "EMPLEADO") return null;

  let barberoId = usuario.barbero?.id ?? null;
  if (!barberoId) {
    try {
      const perfil = await prisma.$transaction(async (tx) => {
        // Comparte el bloqueo de la cuenta con el cambio de rol.
        await tx.$queryRaw`SELECT id FROM \`user\` WHERE id = ${session.user.id} FOR UPDATE`;
        const cuenta = await tx.user.findUnique({
          where: { id: session.user.id },
          select: { id: true, role: true, email: true },
        });
        if (!cuenta || cuenta.role !== usuario.role) return null;
        return asegurarPerfilBarbero(tx, cuenta);
      });
      if (!perfil) return null;
      barberoId = perfil.id;
    } catch {
      console.error("No se pudo asegurar el perfil de barbero.");
      return null;
    }
  }

  return {
    session: {
      ...session,
      user: { ...session.user, role: usuario.role },
    },
    rol: usuario.role,
    barberoId,
  };
});

/**
 * Devuelve la sesión solo si el usuario es ADMIN en BD, o null en caso contrario.
 * No confía en el rol del JWT (puede quedar desactualizado): consulta la BD.
 */
export async function requerirAdmin(): Promise<Session | null> {
  const contexto = await requerirPanel();
  return contexto?.rol === "ADMIN" ? contexto.session : null;
}
