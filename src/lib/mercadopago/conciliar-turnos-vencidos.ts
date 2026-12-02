import { Payment } from "mercadopago";
import { prisma } from "@/lib/prisma";
import { ESTADOS_PAGO_EXPIRABLES } from "@/lib/constants";
import { revalidarCacheTurno } from "@/lib/revalidar/revalidar-cache-turno";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";
import { obtenerClienteMP } from "./obtener-cliente";
import { buscarPagoDelTurno, procesarPagoTurno } from "./procesar-pago-turno";

const TAMANO_LOTE = 5;

/** Revisa intentos de Checkout antes de liberar sus horarios, en lotes acotados. */
export async function conciliarTurnosVencidos(limite: Date, terminarAntesDe: number) {
  let cursor: string | undefined;
  let payment: Payment | undefined;
  let expirados = 0;
  let fallos = 0;

  while (Date.now() < terminarAntesDe) {
    const turnos = await prisma.turno.findMany({
      where: {
        id: cursor ? { gt: cursor } : undefined,
        estado: "PENDIENTE",
        OR: [{ mpPreferenceId: { not: null } }, { mpPaymentId: { not: null } }],
        estadoPago: { in: [...ESTADOS_PAGO_EXPIRABLES, "EN_ACREDITACION"] },
        updatedAt: { lte: limite },
      },
      orderBy: { id: "asc" },
      take: TAMANO_LOTE,
      select: {
        id: true, userId: true, barberoId: true, horarioReservado: true, updatedAt: true,
        estadoPago: true, metodoPago: true, mpPreferenceId: true, mpPaymentId: true,
      },
    });
    if (turnos.length === 0) return { expirados, fallos, completo: true };
    const cliente = payment ??= new Payment(await obtenerClienteMP());

    const resultados = await Promise.allSettled(turnos.map(async (turno) => {
      const enAcreditacion = turno.estadoPago === "EN_ACREDITACION";
      const idPago = await buscarPagoDelTurno(
        cliente, turno.id, enAcreditacion && turno.metodoPago === "MERCADO_PAGO" ? turno.mpPaymentId : null,
      );
      if (idPago) {
        const resultado = await procesarPagoTurno(cliente, idPago, turno.id);
        if (!resultado.ok) throw new Error(resultado.error);
        return 0;
      }
      if (enAcreditacion) return 0;

      // Si hubo una notificación, un nuevo checkout o un cambio de método
      // durante la búsqueda, la expiración queda para otra ejecución.
      const resultado = await prisma.turno.updateMany({
        where: {
          id: turno.id,
          estado: "PENDIENTE",
          estadoPago: turno.estadoPago,
          metodoPago: turno.metodoPago,
          mpPreferenceId: turno.mpPreferenceId,
          mpPaymentId: turno.mpPaymentId,
          updatedAt: turno.updatedAt,
        },
        data: { estado: "CANCELADO", estadoPago: "RECHAZADO", claveSlot: null },
      });
      if (resultado.count > 0) {
        revalidarCacheTurno(turno.barberoId, obtenerFechaSola(turno.horarioReservado), turno.userId);
      }
      return resultado.count;
    }));

    for (const resultado of resultados) {
      if (resultado.status === "fulfilled") expirados += resultado.value;
      else fallos++;
    }
    if (turnos.length < TAMANO_LOTE) return { expirados, fallos, completo: true };
    cursor = turnos.at(-1)?.id;
  }

  return { expirados, fallos, completo: false };
}
