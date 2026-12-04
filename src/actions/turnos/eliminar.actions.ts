"use server";

import { requerirModulo } from "@/lib/modulos/consultas";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { enviarEmailCancelacionTurnoSeguro } from "@/lib/email/enviar-email-cancelacion-turno-seguro";
import { enviarAvisoPushTurno } from "@/lib/notificaciones/enviar-aviso-push-turno";
import { revalidarCacheTurno } from "@/lib/revalidar/revalidar-cache-turno";
import { obtenerTurnoConDetalle } from "@/lib/consultas/obtener-turno-con-detalle";
import { ESTADOS_TURNO } from "@/lib/constants";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";
import type { ActionState } from "@/types/action-state";

export async function deleteTurno(prevState: ActionState, formData: FormData) {
  try {
    await requerirModulo("AGENDA_INTERNA");
    const id = formData.get("id") as string;
    if (!id) return { success: false, error: "ID inválido" };

    const sesion = await requerirAdmin();
    if (!sesion) return { success: false, error: "No autorizado" };

    const turnoToDelete = await obtenerTurnoConDetalle(id);

    if (!turnoToDelete) return { success: false, error: "Turno no encontrado" };

    const turnoEliminado = await prisma.turno.delete({ where: { id } });

    if (turnoEliminado.estado === "PENDIENTE" || turnoEliminado.estado === "CONFIRMADO") {
      after(() => enviarAvisoPushTurno(turnoEliminado, "CANCELADO"));
    }

    const fecha = obtenerFechaSola(turnoToDelete.horarioReservado);
    revalidarCacheTurno(turnoToDelete.barberoId, fecha, turnoToDelete.userId);

    if (turnoToDelete.estado !== ESTADOS_TURNO[3]) {
      await enviarEmailCancelacionTurnoSeguro(
        { ...turnoToDelete, estado: ESTADOS_TURNO[3] },
        "ADMINISTRADOR",
      );
    }

    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: "Error al eliminar turno" };
  }
}
