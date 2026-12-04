"use server";

import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { autorizarCanalReserva, idBloqueoReserva } from "@/lib/turnos/canal-reserva";
import { ModuloNoDisponibleError, requerirModulo } from "@/lib/modulos/consultas";
import { TTL_LOCK_SLOT_MS } from "@/lib/constants";
import { ejecutarConBloqueReserva } from "@/lib/turnos/ejecutar-con-bloque-reserva";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";

export async function crearLockSlot(
  barberoId: string,
  slot: string,
  sessionId: string,
  manual = false
): Promise<{ success: boolean; error?: string }> {
  try {
    const canal = await autorizarCanalReserva(manual, barberoId);
    if (!canal) return { success: false, error: "No autorizado" };

    const id = idBloqueoReserva(sessionId, manual);
    if (!barberoId || !slot || !id) {
      return { success: false, error: "Faltan campos" };
    }

    const horarioReservado = new Date(slot);
    if (isNaN(horarioReservado.getTime())) {
      return { success: false, error: "Horario inválido" };
    }

    const { id: userId } = canal.sesion.user;
    const creado = await prisma.$transaction(async (tx) => {
      return ejecutarConBloqueReserva(tx, barberoId, async () => {
        await requerirModulo(canal.modulo, tx);
        const ahora = new Date();
        await tx.slotLock.deleteMany({ where: { userId } });

        const lockAjeno = await tx.slotLock.findFirst({
          where: { barberoId, horarioReservado, expiresAt: { gt: ahora }, userId: { not: userId } },
          select: { id: true },
        });
        if (lockAjeno) return false;

        await tx.slotLock.create({
          data: {
            barberoId,
            horarioReservado,
            userId,
            sessionId: id,
            expiresAt: new Date(ahora.getTime() + TTL_LOCK_SLOT_MS),
          },
        });
        return true;
      });
    });
    if (!creado) return { success: false, error: "Otro usuario ya seleccionó este horario" };

    revalidateTag(`locks-${barberoId}-${obtenerFechaSola(horarioReservado)}`);

    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof ModuloNoDisponibleError ? error.message : "Error interno" };
  }
}
