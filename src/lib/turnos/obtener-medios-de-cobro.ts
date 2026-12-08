import { prisma } from "@/lib/prisma";
import type { MedioCobroTurno } from "@/types/turno";
import type { Prisma } from "../../../generated/prisma/client";

const MEDIO_POR_ID = new Map<string, MedioCobroTurno>([
  ["mercado-pago", "MERCADO_PAGO"],
  ["transferencia", "TRANSFERENCIA"],
  ["efectivo", "EFECTIVO"],
]);

export async function obtenerMediosDeCobro(
  turnoIds: string[],
  db: Pick<Prisma.TransactionClient, "evento_financiero" | "movimiento"> = prisma,
) {
  const mediosPorTurno = new Map<string, MedioCobroTurno[]>();
  if (!turnoIds.length) return mediosPorTurno;

  const cobros = await db.evento_financiero.findMany({
    where: {
      referencia: { in: turnoIds },
      integracion: "COBROS_MOVIMIENTOS",
      tipo: "INGRESO",
      anuladoEn: null,
    },
    select: { referencia: true, medioId: true, movimientoId: true },
    orderBy: [{ fecha: "asc" }, { id: "asc" }],
  });
  // Los cobros históricos sin medio pueden tenerlo registrado al conciliarse en caja.
  const movimientoIds = cobros.flatMap(({ medioId, movimientoId }) =>
    medioId === "otro" && movimientoId ? [movimientoId] : [],
  );
  const movimientos = movimientoIds.length ? await db.movimiento.findMany({
    where: { id: { in: movimientoIds }, origen: "TURNO", anuladoEn: null },
    select: { id: true, medioId: true, enEfectivo: true },
  }) : [];
  const movimientosPorId = new Map(movimientos.map((movimiento) => [movimiento.id, movimiento]));

  for (const cobro of cobros) {
    const movimiento = cobro.movimientoId ? movimientosPorId.get(cobro.movimientoId) : undefined;
    const medio = movimiento?.enEfectivo ? "EFECTIVO" : MEDIO_POR_ID.get(movimiento?.medioId ?? cobro.medioId);
    const medios = mediosPorTurno.get(cobro.referencia) ?? [];
    if (medio && !medios.includes(medio)) medios.push(medio);
    mediosPorTurno.set(cobro.referencia, medios);
  }

  return mediosPorTurno;
}
