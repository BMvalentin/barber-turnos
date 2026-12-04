"use server";

import { registrarCambioCobroManual } from "@/lib/finanzas/eventos-turno";
import { prisma } from "@/lib/prisma";
import { revalidatePath, revalidateTag } from "next/cache";
import { after } from "next/server";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { ESTADOS_TURNO, ESTADOS_PAGO } from "@/lib/constants";
import { enviarEmailsTurnoConfirmado } from "@/lib/email/enviar-emails-turno-confirmado";
import { enviarAvisoPushTurno } from "@/lib/notificaciones/enviar-aviso-push-turno";
import { INCLUDE_TURNO_CON_DETALLE } from "@/lib/turno-con-detalle";

export async function confirmarTurno(turnoId: string) {
  try {
    const admin = await requerirAdmin();
    if (!admin) return { success: false, error: "No autorizado" };
    if (typeof turnoId !== "string" || !turnoId) {
      return { success: false, error: "ID de turno inválido" };
    }
    const turnoPrevio = await prisma.turno.findUnique({
      where: { id: turnoId },
      select: { id: true, estado: true, tipoPago: true, claveSlot: true, barberoId: true, horarioReservado: true },
    });
    if (!turnoPrevio) return { success: false, error: "No se pudo confirmar el turno" };

    if (turnoPrevio.estado === ESTADOS_TURNO[1]) {
      revalidatePath("/dashboard");
      revalidatePath("/admin/turno");
      return { success: true };
    }
    const claveSlot = `${turnoPrevio.barberoId}|${turnoPrevio.horarioReservado.toISOString()}`;
    const ahora = new Date();
    if (
      turnoPrevio.estado !== ESTADOS_TURNO[0] ||
      turnoPrevio.claveSlot !== claveSlot ||
      turnoPrevio.horarioReservado <= ahora
    ) {
      return { success: false, error: "Este turno ya no admite confirmación" };
    }

    const resultado = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`turno\` WHERE id = ${turnoId} FOR UPDATE`;
      const anterior = await tx.turno.findUnique({ where: { id: turnoId } });
      if (anterior?.metodoPago === "MERCADO_PAGO" &&
          (anterior.mpPreferenceId || anterior.estadoPago === "EN_ACREDITACION")) return null;
      const cambio = await tx.turno.updateMany({
        where: {
          id: turnoId,
          estado: ESTADOS_TURNO[0],
          claveSlot,
          horarioReservado: { gt: ahora },
          tipoPago: turnoPrevio.tipoPago,
        },
        data: {
          estado: ESTADOS_TURNO[1],
          ...(anterior?.metodoPago === "TRANSFERENCIA" && anterior.estadoPago === "EN_ACREDITACION"
            ? { estadoPago: anterior.tipoPago === "TOTAL" ? ESTADOS_PAGO[2] : ESTADOS_PAGO[1] }
            : {}),
        },
      });

      if (cambio.count && anterior) {
        const actual = await tx.turno.findUniqueOrThrow({ where: { id: turnoId } });
        await registrarCambioCobroManual(tx, anterior, actual, admin.user.id);
      }
      return cambio;
    });
    if (!resultado) return { success: false, error: "El turno tiene un cobro iniciado en Mercado Pago. Verificá el pago antes de confirmarlo." };
    if (resultado.count === 0) {
      const turnoActual = await prisma.turno.findUnique({
        where: { id: turnoId },
        select: { estado: true },
      });
      if (turnoActual?.estado === ESTADOS_TURNO[1]) {
        revalidatePath("/dashboard");
        revalidatePath("/admin/turno");
        return { success: true };
      }
      return { success: false, error: "Este turno ya no admite confirmación" };
    }

    const turnoConfirmado = await prisma.turno.findUnique({
      where: { id: turnoId },
      include: INCLUDE_TURNO_CON_DETALLE,
    });
    if (turnoConfirmado) {
      void enviarEmailsTurnoConfirmado(turnoConfirmado);
      if (turnoConfirmado.estado === ESTADOS_TURNO[1]) {
        after(() => enviarAvisoPushTurno(turnoConfirmado, "CONFIRMADO"));
      }
    }

    revalidateTag("turnos-global");
    revalidatePath("/dashboard");
    revalidatePath("/admin/turno");
    return { success: true };
  } catch {
    return { success: false, error: "No se pudo confirmar el turno" };
  }
}
