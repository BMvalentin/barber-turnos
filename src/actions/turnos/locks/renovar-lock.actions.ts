"use server";

import { prisma } from "@/lib/prisma";
import { autorizarCanalReserva, idBloqueoReserva } from "@/lib/turnos/canal-reserva";
import { ModuloNoDisponibleError, requerirModulo } from "@/lib/modulos/consultas";
import { TTL_LOCK_SLOT_MS } from "@/lib/constants";

export async function renovarLockSlot(
  sessionId: string,
  manual = false
): Promise<{ success: boolean; renovado?: boolean; error?: string }> {
  try {
    const canal = await autorizarCanalReserva(manual);
    if (!canal) return { success: false, error: "No autorizado" };

    const id = idBloqueoReserva(sessionId, manual);
    if (!id) {
      return { success: false, error: "Falta sessionId" };
    }

    // Renovar no cambia el conjunto de slots: no revalida caché
    const ahora = new Date();
    const { count } = await prisma.$transaction(async (tx) => {
      await requerirModulo(canal.modulo, tx);
      return tx.slotLock.updateMany({
        where: { sessionId: id, userId: canal.sesion.user.id, expiresAt: { gt: ahora },
          barberoId: "barberoPropio" in canal ? canal.barberoPropio : undefined },
        data: { expiresAt: new Date(ahora.getTime() + TTL_LOCK_SLOT_MS) },
      });
    });

    return { success: true, renovado: count > 0 };
  } catch (error) {
    return { success: false, error: error instanceof ModuloNoDisponibleError ? error.message : "Error interno" };
  }
}
