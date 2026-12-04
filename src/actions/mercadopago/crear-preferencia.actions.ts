"use server";

import { ModuloNoDisponibleError, requerirModulo } from "@/lib/modulos/consultas";
import { prisma } from "@/lib/prisma";
import { Payment, Preference } from "mercadopago";
import { obtenerClienteMP } from "@/lib/mercadopago/obtener-cliente";
import { obtenerUrlApp } from "@/lib/obtener-url-app";
import { obtenerUrlCheckout } from "@/lib/mercadopago/url-checkout";
import { construirPreferenciaPago } from "@/lib/mercadopago/construir-preferencia-pago";
import { buscarPagoDelTurno, esquemaIdTurno, procesarPagoTurno } from "@/lib/mercadopago/procesar-pago-turno";
import { requerirPropietarioOAdmin } from "@/lib/seguridad/requerir-propietario";
import {
  ESTADOS_TURNO,
  ESTADOS_PAGO_REINTENTABLES,
  TIPOS_PAGO,
} from "@/lib/constants";
import type { ActionState } from "@/types/action-state";
import type { DatosPreferenciaPago, TipoPago } from "@/types/mercadopago";

/** Crea la preferencia de pago en Mercado Pago para la seña o el total de un turno. */
export async function crearPreferenciaPago(
  turnoId: string,
  tipoPago: TipoPago,
): Promise<ActionState<DatosPreferenciaPago>> {
  try {
    if (!esquemaIdTurno.safeParse(turnoId).success || !TIPOS_PAGO.includes(tipoPago)) {
      return { success: false, error: "Datos de pago inválidos" };
    }

    const turno = await prisma.turno.findUnique({
      where: { id: turnoId },
      include: {
        user: { select: { name: true, email: true, esInvitado: true, emailContacto: true } },
        servicio: { select: { nombre: true, descripcion: true } },
        barbero: { select: { nombre: true } },
      },
    });
    if (!turno) return { success: false, error: "Turno no encontrado" };

    // Solo el dueño del turno (o un admin) puede generar su preferencia de pago
    const sesionAutorizada = await requerirPropietarioOAdmin(turno.userId);
    if (!sesionAutorizada) return { success: false, error: "No autorizado" };
    if (turno.user.esInvitado && !turno.user.emailContacto) {
      return { success: false, error: "El cliente necesita un correo para pagar con Mercado Pago" };
    }

    const pagoReintentable = (ESTADOS_PAGO_REINTENTABLES as readonly string[]).includes(turno.estadoPago);
    if (!pagoReintentable) {
      return { success: false, error: "Este turno ya no admite más pagos" };
    }
    if (turno.estado !== ESTADOS_TURNO[0] || !turno.claveSlot) {
      return { success: false, error: "Este turno ya no está disponible para pagar" };
    }

    const esTotal = tipoPago === TIPOS_PAGO[1];
    const monto = esTotal ? Number(turno.precioCongelado) : Number(turno.seniaCongelada);
    if (!Number.isFinite(monto) || monto <= 0) {
      return {
        success: false,
        error: esTotal ? "No se pudo calcular el monto total del turno" : "Este servicio no requiere seña",
      };
    }

    await requerirModulo("COBROS_ONLINE");
    const baseUrl = new URL(obtenerUrlApp()).origin;
    const isProduction = process.env.NODE_ENV === "production";
    const mp = await obtenerClienteMP();
    if (turno.mpPreferenceId || turno.mpPaymentId) {
      const payment = new Payment(mp);
      const idPago = await buscarPagoDelTurno(payment, turno.id);
      if (idPago) {
        await procesarPagoTurno(payment, idPago, turno.id);
        return { success: false, error: "Mercado Pago encontró un intento anterior. Revisá el estado del turno." };
      }
    }

    return await prisma.$transaction(async (tx) => {
      await requerirModulo("COBROS_ONLINE", tx);
      const preference = new Preference(mp);

      const body = construirPreferenciaPago(turno, tipoPago, monto, baseUrl, isProduction);
      const response = await preference.create({ body });
      if (!response.id) return { success: false, error: "No se pudo crear la preferencia de pago" };
      const checkout = obtenerUrlCheckout(response, mp.accessToken);
      if (!checkout.url) return { success: false, error: "Mercado Pago no devolvió una URL de pago" };

      // El turno pudo cambiar mientras Mercado Pago preparaba el checkout.
      const guardado = await tx.turno.updateMany({
        where: {
          id: turnoId,
          estado: ESTADOS_TURNO[0],
          estadoPago: turno.estadoPago,
          claveSlot: turno.claveSlot,
          updatedAt: turno.updatedAt,
          mpPreferenceId: turno.mpPreferenceId,
        },
        data: {
          mpPreferenceId: response.id,
          mpPaymentId: null,
          tipoPago,
          metodoPago: "MERCADO_PAGO",
          estadoPago: "PENDIENTE",
        },
      });
      if (guardado.count === 0) return { success: false, error: "El turno cambió. Volvé a revisar su estado." };

      return {
        success: true,
        data: {
          preferenceId: response.id,
          checkoutUrl: checkout.url,
          initPoint: response.init_point,
          sandboxInitPoint: response.sandbox_init_point,
          tipoPago,
          montoSolicitado: monto,
        },
      };
    }, { timeout: 15000 });
  } catch (error) {
    if (error instanceof ModuloNoDisponibleError) return { success: false, error: "Los cobros online están deshabilitados." };
    console.error("Error creando preferencia de pago:", error instanceof Error ? error.name : "Error desconocido");
    return { success: false, error: "No se pudo procesar el pago. Intentalo de nuevo." };
  }
}
