"use server";

import { prisma } from "@/lib/prisma";
import { Payment } from "mercadopago";
import { redirect } from "next/navigation";
import { obtenerClienteMP } from "@/lib/mercadopago/obtener-cliente";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import { requerirPropietarioOAdmin } from "@/lib/seguridad/requerir-propietario";
import {
  buscarPagoDelTurno, esquemaIdPago, esquemaIdTurno, procesarPagoTurno,
} from "@/lib/mercadopago/procesar-pago-turno";
import { ESTADOS_TURNO, ESTADOS_PAGO_ACREDITADOS } from "@/lib/constants";
import type { ActionState } from "@/types/action-state";
import type { TurnoPagoConfirmado } from "@/types/turno";

const incluirRelaciones = {
  user: { select: { name: true } },
  servicio: { select: { nombre: true } },
  barbero: { select: { nombre: true } },
} as const;

/** Confirma el pago de un turno verificando el pago contra la API de Mercado Pago. */
export async function confirmarPagoTurno(
  turnoId: string,
  paymentId?: string,
): Promise<ActionState<TurnoPagoConfirmado>> {
  try {
    if (!esquemaIdTurno.safeParse(turnoId).success) {
      return { success: false, error: "ID de turno inválido" };
    }
    if (paymentId !== undefined && !esquemaIdPago.safeParse(paymentId).success) {
      return { success: false, error: "ID de pago inválido" };
    }

    const session = await requerirSesion();
    if (!session?.user) return { success: false, error: "Iniciá sesión para confirmar tu pago" };

    const turno = await prisma.turno.findUnique({
      where: { id: turnoId },
      include: incluirRelaciones,
      omit: { elegibleComision: true, porcentajeAlCompletar: true },
    });
    if (!turno) return { success: false, error: "Turno no encontrado" };

    // Solo el dueño del turno (o un admin) puede confirmar su pago
    const sesionAutorizada = await requerirPropietarioOAdmin(turno.userId);
    if (!sesionAutorizada) return { success: false, error: "No autorizado" };

    // Un turno ya confirmado solo acredita este pago si conserva su ID verificado.
    if (turno.estado === ESTADOS_TURNO[1] || turno.estado === ESTADOS_TURNO[2]) {
      if (
        !turno.mpPaymentId || (paymentId && turno.mpPaymentId !== paymentId) ||
        turno.metodoPago !== "MERCADO_PAGO" ||
        !(ESTADOS_PAGO_ACREDITADOS as readonly string[]).includes(turno.estadoPago)
      ) {
        return { success: false, error: "No se pudo verificar este pago" };
      }
      return {
        success: true,
        data: {
          ...turno,
          precioCongelado: Number(turno.precioCongelado),
          seniaCongelada: Number(turno.seniaCongelada),
        },
      };
    }

    if ((turno.estado !== "PENDIENTE" && turno.estado !== "CANCELADO") ||
        !(turno.mpPreferenceId || (turno.metodoPago === "MERCADO_PAGO" && turno.mpPaymentId))) {
      return { success: false, error: "El turno no tiene un pago de Mercado Pago para verificar" };
    }

    const payment = new Payment(await obtenerClienteMP());
    const id = paymentId ?? await buscarPagoDelTurno(
      payment, turno.id, turno.estadoPago === "EN_ACREDITACION" ? turno.mpPaymentId : null,
    );
    if (!id) return { success: false, error: "Mercado Pago todavía no informó un pago para este turno" };
    const resultado = await procesarPagoTurno(payment, id, turno.id);

    if (!resultado.ok) return { success: false, error: resultado.error };

    const turnoActualizado = await prisma.turno.findUnique({
      where: { id: turnoId },
      include: incluirRelaciones,
      omit: { elegibleComision: true, porcentajeAlCompletar: true },
    });
    if (!turnoActualizado) return { success: false, error: "Turno no encontrado" };
    if (!ESTADOS_PAGO_ACREDITADOS.some((estado) => estado === turnoActualizado.estadoPago) ||
        turnoActualizado.metodoPago !== "MERCADO_PAGO" || turnoActualizado.mpPaymentId !== id ||
        !(turnoActualizado.estado === "CONFIRMADO" || turnoActualizado.estado === "COMPLETADO" || turnoActualizado.estado === "CANCELADO")) {
      return { success: false, error: "El pago todavía no está acreditado" };
    }

    return {
      success: true,
      data: {
        ...turnoActualizado,
        precioCongelado: Number(turnoActualizado.precioCongelado),
        seniaCongelada: Number(turnoActualizado.seniaCongelada),
      },
    };
  } catch (error) {
    console.error("Error confirmando pago:", error instanceof Error ? error.name : "Error desconocido");
    return { success: false, error: "No se pudo confirmar el pago. Intentalo de nuevo." };
  }
}

/** Actualiza el estado desde un POST y vuelve a la vista de solo lectura. */
export async function actualizarEstadoPagoRetorno(turnoId: string, paymentId?: string): Promise<void> {
  if (!esquemaIdTurno.safeParse(turnoId).success) redirect("/pago/status");
  const id = esquemaIdPago.safeParse(paymentId);
  const resultado = await confirmarPagoTurno(turnoId, id.success ? id.data : undefined);
  const parametros = new URLSearchParams({ turnoId });
  const idVerificado = resultado.success ? resultado.data?.mpPaymentId : undefined;
  if (idVerificado) parametros.set("payment_id", idVerificado);
  else if (id.success) parametros.set("payment_id", id.data);
  redirect(`/pago/status?${parametros}`);
}
