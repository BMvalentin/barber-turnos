import { Payment } from "mercadopago";
import { z } from "zod";
import { confirmarTurnoPorPago, type ResultadoConfirmacionPago } from "@/lib/confirmar-turno-por-pago";
import { ESTADOS_PAGO, ESTADOS_TURNO } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { revalidarCacheTurno } from "@/lib/revalidar/revalidar-cache-turno";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";

export const esquemaIdTurno = z.string().regex(/^[\w-]{1,191}$/);
export const esquemaIdPago = z.string().regex(/^\d{1,32}$/);
const idApi = z.union([esquemaIdPago, z.number().int().positive().transform(String)]);
const estadosEnProceso = ["pending", "in_process", "authorized", "in_mediation"];
const estadosTerminales = ["rejected", "cancelled", "canceled", "refunded", "charged_back"];
const opcionesConsulta = { timeout: 3000 };

const esquemaPago = z.object({
  id: idApi,
  external_reference: esquemaIdTurno,
  status: z.string().min(1),
  currency_id: z.literal("ARS"),
  transaction_amount: z.number().positive(),
  metadata: z.object({ tipoPago: z.string().optional(), tipo_pago: z.string().optional() }).nullish(),
});

const esquemaBusqueda = z.object({
  paging: z.object({ total: z.number().int().nonnegative() }),
  results: z.array(z.object({ id: idApi, status: z.string().min(1), external_reference: esquemaIdTurno })),
});

/** Busca un pago vigente por referencia cuando falta el ID o hubo otro intento. */
export async function buscarPagoDelTurno(payment: Payment, turnoId: string, idEnAcreditacion?: string | null) {
  const respuesta = await payment.search({
    options: { external_reference: turnoId, sort: "date_created", criteria: "desc", limit: 30 },
    requestOptions: opcionesConsulta,
  });
  const { results, paging } = esquemaBusqueda.parse(respuesta);
  if (results.some((pago) => pago.external_reference !== turnoId)) {
    throw new Error("Mercado Pago devolvió una referencia distinta en la búsqueda");
  }
  const vigente = results.find((pago) => pago.status === "approved") ??
    results.find((pago) => !estadosTerminales.includes(pago.status));
  if (vigente) return vigente.id;
  if (idEnAcreditacion) return idEnAcreditacion;
  if (paging.total > results.length) throw new Error("Búsqueda de pagos incompleta");
  return null;
}

/** Consulta los datos vigentes de Mercado Pago antes de aplicar una transición. */
export async function procesarPagoTurno(
  payment: Payment,
  paymentId: string,
  turnoEsperado?: string,
): Promise<ResultadoConfirmacionPago> {
  if (!esquemaIdPago.safeParse(paymentId).success) return { ok: false, error: "ID de pago inválido" };
  const datos = esquemaPago.safeParse(await payment.get({ id: paymentId, requestOptions: opcionesConsulta }));
  if (!datos.success || datos.data.id !== paymentId ||
      (turnoEsperado !== undefined && datos.data.external_reference !== turnoEsperado)) {
    return { ok: false, error: "El pago no coincide con los datos de la reserva" };
  }

  const pago = datos.data;
  if (pago.status === "approved") {
    return confirmarTurnoPorPago({
      turnoId: pago.external_reference,
      estadoPago: pago.status,
      referencia: pago.external_reference,
      montoPago: pago.transaction_amount,
      paymentId: pago.id,
      tipoPago: pago.metadata?.tipo_pago ?? pago.metadata?.tipoPago,
    });
  }

  const turno = await prisma.turno.findUnique({
    where: { id: pago.external_reference },
    select: { id: true, userId: true, barberoId: true, horarioReservado: true },
  });
  if (!turno) return { ok: false, error: "Turno no encontrado" };

  const dondePendiente = { id: turno.id, estado: ESTADOS_TURNO[0], metodoPago: "MERCADO_PAGO" };
  let cambios = 0;
  if (estadosEnProceso.includes(pago.status)) {
    const resultado = await prisma.turno.updateMany({
      where: {
        ...dondePendiente,
        OR: [
          { estadoPago: ESTADOS_PAGO[0] },
          {
            estadoPago: { in: [ESTADOS_PAGO[4], ESTADOS_PAGO[5]] },
            OR: [{ mpPaymentId: null }, { mpPaymentId: { not: pago.id } }],
          },
          { mpPaymentId: null, estadoPago: ESTADOS_PAGO[6] },
        ],
      },
      data: { mpPaymentId: pago.id, estadoPago: ESTADOS_PAGO[6] },
    });
    cambios = resultado.count;
  } else if (estadosTerminales.includes(pago.status)) {
    const esDevolucion = pago.status === "refunded" || pago.status === "charged_back";
    const estadoPago = pago.status === "rejected" ? ESTADOS_PAGO[4] : ESTADOS_PAGO[5];
    const resultado = await prisma.turno.updateMany({
      where: {
        ...dondePendiente,
        estadoPago: { in: [ESTADOS_PAGO[0], ESTADOS_PAGO[6]] },
        OR: [
          { mpPaymentId: pago.id },
          { mpPaymentId: null, estadoPago: ESTADOS_PAGO[0] },
        ],
      },
      data: { mpPaymentId: pago.id, estadoPago },
    });
    cambios = resultado.count;

    if (esDevolucion) {
      const cancelados = await prisma.turno.updateMany({
        where: {
          id: turno.id,
          metodoPago: "MERCADO_PAGO",
          mpPaymentId: pago.id,
          estado: { in: [ESTADOS_TURNO[1], ESTADOS_TURNO[2]] },
        },
        data: { estado: ESTADOS_TURNO[3], estadoPago, claveSlot: null },
      });
      cambios += cancelados.count;
    }
  }
  if (cambios > 0) {
    revalidarCacheTurno(turno.barberoId, obtenerFechaSola(turno.horarioReservado), turno.userId);
  }
  return { ok: true, turnoId: turno.id };
}
