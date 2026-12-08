"use server";

import { ErrorCobroManual, registrarCambioCobroManual, type TurnoParaRegistroFinanciero } from "@/lib/finanzas/eventos-turno";
import { after } from "next/server";
import { enviarEmailsTurnoConfirmado } from "@/lib/email/enviar-emails-turno-confirmado";
import { enviarEmailTurnoSeguro } from "@/lib/email/enviar-email-turno-seguro";
import { enviarEmailCancelacionTurnoSeguro } from "@/lib/email/enviar-email-cancelacion-turno-seguro";
import { enviarAvisoPushTurno } from "@/lib/notificaciones/enviar-aviso-push-turno";
import { revalidarCacheTurno, revalidarVentasTurnos } from "@/lib/revalidar/revalidar-cache-turno";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { actualizarTurnoEnTransaccion } from "@/lib/turnos/actualizar-turno-en-transaccion";
import { obtenerMediosDeCobro } from "@/lib/turnos/obtener-medios-de-cobro";
import { ERROR_MEDIO_COBRO_MANUAL, leerCobroManual, requiereMedioCobroManual } from "@/lib/pagos/cobro-manual";
import { serializarTurnoConDetalle } from "@/lib/serializar-turno-con-detalle";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";
import { esConflictoHorario } from "@/lib/interpretar-error-turno";
import { ESTADOS_PAGO, ESTADOS_PAGO_ACREDITADOS, ESTADOS_PAGO_MANUALES, ESTADOS_TURNO, MINIMO_ANTICIPACION_MS } from "@/lib/constants";
import type { ActionState } from "@/types/action-state";
import type { EstadoFormularioTurno, TurnoListado } from "@/types/turno";
import type { turno_estado } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";

type FilaCambioPago = Omit<TurnoParaRegistroFinanciero, "elegibleComision"> & {
  elegibleComision: boolean | number;
};

function esEstadoTurno(valor: unknown): valor is turno_estado {
  return typeof valor === "string" && ESTADOS_TURNO.some((estado) => estado === valor);
}

function esEstadoPagoManual(valor: unknown): valor is (typeof ESTADOS_PAGO_MANUALES)[number] {
  return typeof valor === "string" && ESTADOS_PAGO_MANUALES.some((estado) => estado === valor);
}

function esEstadoPago(valor: unknown): valor is (typeof ESTADOS_PAGO)[number] {
  return typeof valor === "string" && ESTADOS_PAGO.some((estado) => estado === valor);
}

export async function actualizarTurno(
  prevState: EstadoFormularioTurno,
  formData: FormData,
): Promise<EstadoFormularioTurno> {
  try {
    const id = formData.get("id");
    if (typeof id !== "string" || !id) {
      return { success: false, error: "ID de turno no proporcionado" };
    }

    const sesion = await requerirAdmin();
    if (!sesion?.user?.id) return { success: false, error: "No autorizado" };

    const turnoActual = await prisma.turno.findUnique({
      where: { id },
      select: {
        servicioId: true,
        barberoId: true,
        horarioReservado: true,
        estado: true,
        estadoPago: true,
      },
    });
    if (!turnoActual) return { success: false, error: "Turno no encontrado" };
    if (turnoActual.estado === ESTADOS_TURNO[2]) {
      return { success: false, error: "No se pueden editar turnos completados" };
    }
    const estadoPagoPrevio = formData.get("estadoPagoPrevio");
    if (estadoPagoPrevio !== null && estadoPagoPrevio !== turnoActual.estadoPago) {
      return { success: false, error: "El estado del pago cambió. Volvé a abrir el turno." };
    }

    const servicioId = formData.get("servicioId") || turnoActual.servicioId;
    const barberoId = formData.get("barberoId") || turnoActual.barberoId;
    const horarioRecibido = formData.get("horarioReservado") || turnoActual.horarioReservado.toISOString();
    if (typeof servicioId !== "string" || typeof barberoId !== "string" || typeof horarioRecibido !== "string") {
      return { success: false, error: "Datos inválidos" };
    }

    const horario = new Date(horarioRecibido);
    if (Number.isNaN(horario.getTime())) return { success: false, error: "Fecha inválida" };

    const estadoRecibido = formData.get("estado");
    if (estadoRecibido !== null && !esEstadoTurno(estadoRecibido)) {
      return { success: false, error: "Estado de turno inválido" };
    }
    const estado = estadoRecibido ?? turnoActual.estado;
    const estadoPagoRecibido = formData.get("estadoPago");
    if (
      estadoPagoRecibido !== null &&
      !esEstadoPagoManual(estadoPagoRecibido) &&
      estadoPagoRecibido !== turnoActual.estadoPago
    ) {
      return { success: false, error: "Estado de pago inválido" };
    }
    const estadoPago = (
      /* Cancelar recién ahora fuerza el pago a RECHAZADO. Si el turno ya estaba
         cancelado, editar estado/pago no lo vuelve a modificar. */
      estado === ESTADOS_TURNO[3] && turnoActual.estado !== ESTADOS_TURNO[3]
        ? ESTADOS_PAGO[4]
        : estadoPagoRecibido !== null
          ? estadoPagoRecibido
          : turnoActual.estadoPago
    );
    const registrarCobro = requiereMedioCobroManual(estadoPago, turnoActual.estadoPago);
    const medioCobroManual = registrarCobro ? leerCobroManual(formData) : undefined;
    if (registrarCobro && !medioCobroManual) {
      return { success: false, error: ERROR_MEDIO_COBRO_MANUAL };
    }

    const solicitaReprogramar =
      servicioId !== turnoActual.servicioId ||
      barberoId !== turnoActual.barberoId ||
      horario.getTime() !== turnoActual.horarioReservado.getTime();
    if (solicitaReprogramar && horario.getTime() <= Date.now() + MINIMO_ANTICIPACION_MS) {
      return { success: false, error: "El nuevo horario debe ser con al menos 10 minutos de anticipación" };
    }

    const resultado = await actualizarTurnoEnTransaccion({
      id,
      barberoIdPrevio: turnoActual.barberoId,
      servicioId,
      barberoId,
      horario,
      estado,
      estadoPago,
      estadoPagoPrevio: turnoActual.estadoPago,
      medioCobroManual,
      idUsuarioActual: sesion.user.id,
    });
    if (!resultado.ok) {
      return {
        success: false,
        error: resultado.error,
        ...(esConflictoHorario(resultado.error) && { horarioNoDisponible: { barberoId, horario: horario.toISOString() } }),
      };
    }

    const { turno, turnoAnterior } = resultado;
    const fechaAnterior = obtenerFechaSola(turnoAnterior.horarioReservado);
    const fechaActual = obtenerFechaSola(turno.horarioReservado);
    const cambiaBarbero = turno.barberoId !== turnoAnterior.barberoId;
    const cambiaHorario = turno.horarioReservado.getTime() !== turnoAnterior.horarioReservado.getTime();
    const cambiaReserva = cambiaBarbero || cambiaHorario || turno.servicioId !== turnoAnterior.servicioId;
    if (cambiaReserva || turno.estado !== turnoAnterior.estado) {
      revalidarCacheTurno(turno.barberoId, fechaActual, turno.userId);
      if (cambiaBarbero || fechaActual !== fechaAnterior) {
        revalidarCacheTurno(turnoAnterior.barberoId, fechaAnterior, turnoAnterior.userId);
      }
    } else if (turno.estadoPago !== turnoAnterior.estadoPago) {
      revalidarVentasTurnos();
    }

    if (turno.estado === "CANCELADO" && turnoAnterior.estado !== "CANCELADO") {
      after(async () => {
        await Promise.allSettled([
          enviarEmailCancelacionTurnoSeguro(turno, "ADMINISTRADOR"),
          enviarAvisoPushTurno(turno, "CANCELADO"),
        ]);
      });
    }
    if (turno.estado === "PENDIENTE" || turno.estado === "CONFIRMADO") {
      const seConfirmo = turno.estado === "CONFIRMADO" && turnoAnterior.estado !== "CONFIRMADO";
      if (seConfirmo || cambiaReserva) {
        after(async () => {
          const avisos: Promise<unknown>[] = [
            enviarAvisoPushTurno(turno, seConfirmo ? "CONFIRMADO" : "ACTUALIZADO"),
          ];
          if (cambiaBarbero) avisos.push(enviarAvisoPushTurno(turno, "NUEVO_BARBERO"));
          if (seConfirmo) avisos.push(enviarEmailsTurnoConfirmado(turno));
          else if (cambiaHorario) avisos.push(enviarEmailTurnoSeguro(turno, "ACTUALIZADO"));
          await Promise.allSettled(avisos);
        });
      }
    }

    return {
      success: true,
      data: { ...serializarTurnoConDetalle(turno), ...(resultado.mediosCobro && { mediosCobro: resultado.mediosCobro }) },
    };
  } catch (error) {
    console.error("Error al actualizar turno:", error);
    return { success: false, error: "Error al actualizar el turno" };
  }
}

export async function actualizarEstadoPagoTurno(
  id: unknown,
  estadoPago: unknown,
  estadoAnterior: unknown,
  medioRecibido?: unknown,
): Promise<ActionState<Pick<TurnoListado, "estado" | "estadoPago" | "metodoPago" | "mediosCobro">>> {
  try {
    const sesion = await requerirAdmin();
    if (!sesion?.user?.id) return { success: false, error: "No autorizado" };
    if (typeof id !== "string" || !id.trim()) {
      return { success: false, error: "ID de turno inválido" };
    }
    if (!esEstadoPagoManual(estadoPago)) {
      return { success: false, error: "Estado de pago inválido" };
    }
    if (!esEstadoPago(estadoAnterior)) {
      return { success: false, error: "Estado de pago anterior inválido" };
    }
    if (estadoAnterior === ESTADOS_PAGO[1] && estadoPago === ESTADOS_PAGO[0]) {
      return { success: false, error: "Un pago señado no puede volver a pendiente" };
    }
    const registrarCobro = requiereMedioCobroManual(estadoPago, estadoAnterior);
    const medioCobroManual = registrarCobro ? leerCobroManual(medioRecibido) : undefined;
    if (registrarCobro && !medioCobroManual) {
      return { success: false, error: ERROR_MEDIO_COBRO_MANUAL };
    }

    const cambio = await prisma.$transaction(async (tx) => {
      const [fila] = await tx.$queryRaw<FilaCambioPago[]>`
        SELECT id, estado, estadoPago, tipoPago, precioCongelado, seniaCongelada,
          metodoPago, mpPreferenceId, elegibleComision, porcentajeAlCompletar, barberoId, servicioId
        FROM turno WHERE id = ${id} FOR UPDATE`;
      if (!fila) return null;

      const anterior = { ...fila, elegibleComision: Number(fila.elegibleComision) === 1 };
      let turno = anterior;
      let modificado = false;
      if (anterior.estadoPago === estadoAnterior && anterior.estadoPago !== "PAGADO" && anterior.estado !== "CANCELADO") {
        const { count } = await tx.turno.updateMany({
          where: { id, estadoPago: estadoAnterior, estado: anterior.estado },
          data: { estadoPago },
        });
        if (count === 1) {
          turno = { ...anterior, estadoPago };
          await registrarCambioCobroManual(tx, anterior, turno, sesion.user.id, medioCobroManual);
          modificado = true;
        }
      }
      const cobros = ESTADOS_PAGO_ACREDITADOS.some((estado) => estado === turno.estadoPago)
        ? await obtenerMediosDeCobro([id], tx)
        : undefined;
      return { modificado, turno, mediosCobro: cobros?.get(id) };
    });
    if (!cambio) return { success: false, error: "Turno no encontrado" };
    const { modificado, turno, mediosCobro } = cambio;
    const data = { estado: turno.estado, estadoPago: turno.estadoPago, metodoPago: turno.metodoPago, mediosCobro };
    if (!modificado) {
      return {
        success: false,
        error: turno.estado === ESTADOS_TURNO[3] || turno.estadoPago === ESTADOS_PAGO[2]
          ? "El estado del pago de un turno pagado o cancelado no se puede modificar."
          : "El estado del pago cambió. Revisá el valor actual e intentá de nuevo.",
        data,
      };
    }

    revalidarVentasTurnos();
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error instanceof ErrorCobroManual ? error.message : "No se pudo actualizar el estado del pago" };
  }
}
