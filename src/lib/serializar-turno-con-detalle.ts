import type { Prisma, turno } from "../../generated/prisma/client";
import type { TurnoConDetalle, TurnoResumen } from "@/types/turno";
import { INCLUDE_TURNO_CON_DETALLE } from "@/lib/turno-con-detalle";

type TurnoConDetallePayload = Prisma.turnoGetPayload<{
  include: typeof INCLUDE_TURNO_CON_DETALLE;
}>;

export function serializarTurno(turno: turno): TurnoResumen {
  return {
    id: turno.id, userId: turno.userId, clienteNombre: turno.clienteNombre,
    clienteApellido: turno.clienteApellido, clienteTelefono: turno.clienteTelefono, clienteEmail: turno.clienteEmail,
    barberoId: turno.barberoId, servicioId: turno.servicioId, horarioReservado: turno.horarioReservado,
    recordatorioPushPara: turno.recordatorioPushPara, estado: turno.estado, estadoPago: turno.estadoPago,
    tipoPago: turno.tipoPago, metodoPago: turno.metodoPago, mpPaymentId: turno.mpPaymentId,
    mpPreferenceId: turno.mpPreferenceId, claveSlot: turno.claveSlot, createdAt: turno.createdAt, updatedAt: turno.updatedAt,
    precioCongelado: Number(turno.precioCongelado), seniaCongelada: Number(turno.seniaCongelada),
  };
}

/* Serializa los importes Prisma antes de cruzar el límite del servidor. */
export function serializarTurnoConDetalle(turno: TurnoConDetallePayload): TurnoConDetalle {
  return {
    ...serializarTurno(turno),
    user: turno.user,
    barbero: turno.barbero,
    servicio: {
      ...turno.servicio,
      precio: Number(turno.servicio.precio),
      senia: Number(turno.servicio.senia),
      descuento: Number(turno.servicio.descuento),
    },
  };
}
