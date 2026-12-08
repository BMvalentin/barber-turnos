import { congelarComision, ErrorCobroManual, registrarCambioCobroManual } from "@/lib/finanzas/eventos-turno";
import { prisma } from "@/lib/prisma";
import { interpretarErrorTurno } from "@/lib/interpretar-error-turno";
import { INCLUDE_TURNO_CON_DETALLE } from "@/lib/turno-con-detalle";
import { ejecutarConBloqueReserva } from "@/lib/turnos/ejecutar-con-bloque-reserva";
import { validarReservaEnTransaccion } from "@/lib/turnos/validar-reserva-en-transaccion";
import { ESTADOS_TURNO } from "@/lib/constants";
import { obtenerMediosDeCobro } from "@/lib/turnos/obtener-medios-de-cobro";
import type { CobroManual } from "@/lib/pagos/cobro-manual";
import type { MedioCobroTurno } from "@/types/turno";
import { Prisma, type estado_pago, type turno, type turno_estado } from "../../../generated/prisma/client";

type ParametrosActualizarTurno = {
  id: string;
  barberoIdPrevio: string;
  servicioId: string;
  barberoId: string;
  horario: Date;
  estado: turno_estado;
  estadoPago: estado_pago;
  estadoPagoPrevio: estado_pago;
  medioCobroManual?: CobroManual;
  idUsuarioActual: string;
};

type TurnoActualizado = Prisma.turnoGetPayload<{
  include: typeof INCLUDE_TURNO_CON_DETALLE;
}>;

type ActualizacionTurno = { turno: TurnoActualizado; turnoAnterior: turno; mediosCobro?: MedioCobroTurno[] };

type ResultadoActualizarTurno =
  | ({ ok: true } & ActualizacionTurno)
  | { ok: false; error: string };

function esEstadoActivo(estado: turno_estado): boolean {
  return estado === ESTADOS_TURNO[0] || estado === ESTADOS_TURNO[1];
}

function crearClaveSlot(barberoId: string, horario: Date): string {
  return `${barberoId}|${horario.toISOString()}`;
}

/** Reprograma con validación e intervalos serializados por agenda diaria. */
export async function actualizarTurnoEnTransaccion(
  parametros: ParametrosActualizarTurno,
): Promise<ResultadoActualizarTurno> {
  try {
    const bloqueos = [parametros.barberoIdPrevio, parametros.barberoId]
      .sort((primero, segundo) => primero.localeCompare(segundo));

    const resultado = await prisma.$transaction(async (tx) => {
      const actualizar = async (): Promise<ActualizacionTurno> => {
        await tx.$queryRaw`SELECT id FROM turno WHERE id = ${parametros.id} FOR UPDATE`;
        const turnoAnterior = await tx.turno.findUnique({
          where: { id: parametros.id },
        });
        if (!turnoAnterior) throw new Error("TURNO_INEXISTENTE");
        // Si el turno cambió de barbero, ya no tenemos bloqueada la agenda de origen.
        if (turnoAnterior.barberoId !== parametros.barberoIdPrevio) throw new Error("BARBERO_MODIFICADO");
        if (turnoAnterior.estado === ESTADOS_TURNO[2]) {
          throw new Error("TURNO_COMPLETADO_NO_EDITABLE");
        }

        if (parametros.estadoPagoPrevio !== turnoAnterior.estadoPago) {
          throw new Error("PAGO_MODIFICADO");
        }

        const claveSlot = esEstadoActivo(parametros.estado)
          ? crearClaveSlot(parametros.barberoId, parametros.horario)
          : null;
        const debeValidarReserva = claveSlot !== null && (
          turnoAnterior.claveSlot !== claveSlot ||
          turnoAnterior.barberoId !== parametros.barberoId ||
          turnoAnterior.horarioReservado.getTime() !== parametros.horario.getTime() ||
          turnoAnterior.estado !== parametros.estado ||
          turnoAnterior.servicioId !== parametros.servicioId
        );
        const servicio = debeValidarReserva
          ? await validarReservaEnTransaccion(tx, {
              servicioId: parametros.servicioId,
              barberoId: parametros.barberoId,
              userId: turnoAnterior.userId,
              inicio: parametros.horario,
              idUsuarioActual: parametros.idUsuarioActual,
              turnoIdAExcluir: parametros.id,
            })
          : null;

        const datosActualizacion = {
          servicioId: parametros.servicioId,
          barberoId: parametros.barberoId,
          horarioReservado: parametros.horario,
          estado: parametros.estado,
          estadoPago: parametros.estadoPago,
          /* Solo se re-congelan los importes cuando cambia el servicio; si el
             admin solo edita estado/pago se preservan los importes históricos. */
          ...(servicio && turnoAnterior.servicioId !== parametros.servicioId
            ? { precioCongelado: servicio.precio, seniaCongelada: servicio.senia }
            : {}),
          claveSlot,
        };

        let turno: TurnoActualizado | null;
        if (
          parametros.estado === ESTADOS_TURNO[3] &&
          turnoAnterior.estado !== ESTADOS_TURNO[3]
        ) {
          const actualizacion = await tx.turno.updateMany({
            where: {
              id: parametros.id,
              estado: turnoAnterior.estado,
            },
            data: datosActualizacion,
          });
          if (actualizacion.count !== 1) throw new Error("CANCELACION_NO_DISPONIBLE");
          turno = await tx.turno.findUnique({
            where: { id: parametros.id },
            include: INCLUDE_TURNO_CON_DETALLE,
          });
        } else {
          turno = await tx.turno.update({
            where: { id: parametros.id },
            data: datosActualizacion,
            include: INCLUDE_TURNO_CON_DETALLE,
          });
        }
        if (!turno) throw new Error("TURNO_INEXISTENTE");

        await registrarCambioCobroManual(tx, turnoAnterior, turno, parametros.idUsuarioActual, parametros.medioCobroManual);
        if (turno.elegibleComision && turno.estado === "COMPLETADO") {
          const barbero = await tx.barbero.findUniqueOrThrow({ where: { id: turno.barberoId }, select: { porcentajeGanancia: true } });
          const congelado = await congelarComision(tx, turno, barbero.porcentajeGanancia);
          turno = { ...turno, ...congelado };
        }
        const cobros = parametros.medioCobroManual ? await obtenerMediosDeCobro([turno.id], tx) : undefined;
        return { turno, turnoAnterior, mediosCobro: cobros?.get(turno.id) };
      };

      const ejecutarSegundoBloque = async () => {
        if (bloqueos[0] === bloqueos[1]) {
          return actualizar();
        }
        return ejecutarConBloqueReserva(
          tx,
          bloqueos[1],
          actualizar,
        );
      };

      return ejecutarConBloqueReserva(
        tx,
        bloqueos[0],
        ejecutarSegundoBloque,
      );
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      maxWait: 10000,
      timeout: 15000,
    });

    return { ok: true, ...resultado };
  } catch (error) {
    if (error instanceof ErrorCobroManual) return { ok: false, error: error.message };
    if (error instanceof Error && error.message === "TURNO_COMPLETADO_NO_EDITABLE") {
      return { ok: false, error: "No se pueden editar turnos completados" };
    }
    if (error instanceof Error && error.message === "PAGO_MODIFICADO") {
      return { ok: false, error: "El estado del pago cambió. Actualizá el turno e intentá de nuevo." };
    }
    if (error instanceof Error && error.message === "BARBERO_MODIFICADO") {
      return { ok: false, error: "El turno cambió de barbero. Volvé a abrirlo e intentá de nuevo." };
    }
    const mensaje = interpretarErrorTurno(error);
    if (mensaje) return { ok: false, error: mensaje };
    if (error instanceof Error && error.message === "CANCELACION_NO_DISPONIBLE") {
      return { ok: false, error: "El turno ya fue cancelado o dejó de estar disponible" };
    }
    if (error instanceof Error && error.message === "TURNO_INEXISTENTE") {
      return { ok: false, error: "Turno no encontrado" };
    }
    console.error(error);
    return { ok: false, error: "Error al actualizar el turno" };
  }
}
