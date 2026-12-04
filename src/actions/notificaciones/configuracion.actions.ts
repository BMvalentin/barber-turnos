"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { requerirModulo } from "@/lib/modulos/consultas";
import { esquemaAvisosDesactivados, OPCIONES_AVISOS_TURNO } from "@/lib/notificaciones/politica-turnos";
import type { ActionState } from "@/types/action-state";

export async function guardarAvisosTurnos(_previo: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Configuración inválida." };
  const activos = esquemaAvisosDesactivados.safeParse(datos.getAll("activo"));
  if (!activos.success) return { success: false, error: "Configuración inválida." };
  const desactivadas = Object.keys(OPCIONES_AVISOS_TURNO).filter((clave) => !activos.data.includes(clave));

  try {
    await prisma.$transaction(async (tx) => {
      await requerirModulo("NOTIFICACIONES_TURNOS", tx);
      await tx.ajustes_notificaciones_turnos.upsert({
        where: { id: 1 }, create: { id: 1, desactivadas, actorId: admin.user.id },
        update: { desactivadas, actorId: admin.user.id },
      });
    });
    revalidatePath("/admin/config/notificaciones");
    return { success: true, aviso: "Configuración guardada." };
  } catch {
    return { success: false, error: "No se pudo guardar la configuración de avisos." };
  }
}
