import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../generated/prisma/client";
import { z } from "zod";
import { saldoLiquidacion } from "./saldo-liquidacion";

const filtroListado = z.object({
  empleado: z.string().max(191).catch(""), desde: z.iso.date().catch(""), hasta: z.iso.date().catch(""),
  estado: z.enum(["PENDIENTE", "PARCIAL", "PAGADA", "ANULADA"]).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10000).catch(1),
});

export async function totalizarLiquidaciones(where: Prisma.liquidacion_empleadoWhereInput = {}) {
  const { _sum } = await prisma.liquidacion_empleado.aggregate({ where: { AND: [where, { estado: { not: "ANULADA" } }] },
    _sum: { total: true, aplicado: true, pagado: true } });
  const total = _sum.total ?? BigInt(0);
  const pagado = _sum.pagado ?? BigInt(0);
  const aplicado = _sum.aplicado ?? BigInt(0);
  return { total, pagado, aplicado, saldo: saldoLiquidacion({ total, pagado, aplicado }) };
}

export async function consultarLiquidaciones(entrada: unknown, titularId?: string) {
  const filtros = filtroListado.parse(entrada);
  const donde = { empleadoId: titularId ?? (filtros.empleado || undefined), estado: filtros.estado,
    desde: filtros.hasta ? { lte: new Date(filtros.hasta) } : undefined,
    hasta: filtros.desde ? { gte: new Date(filtros.desde) } : undefined } satisfies Prisma.liquidacion_empleadoWhereInput;
  const limite = 20;
  const [filas, cantidades, totales] = await Promise.all([
    prisma.liquidacion_empleado.findMany({ where: donde, include: { empleado: { select: { id: true, nombre: true } } },
      orderBy: [{ emitidaEn: "desc" }, { id: "desc" }], take: limite + 1, skip: (filtros.pagina - 1) * limite }),
    titularId ? prisma.pago_empleado.findMany({ where: { empleadoId: titularId }, include: { medio: { select: { nombre: true } } },
      orderBy: [{ fecha: "desc" }, { id: "desc" }], take: limite + 1, skip: (filtros.pagina - 1) * limite }) : [],
    totalizarLiquidaciones(donde),
  ]);
  return { filtros, filas: filas.slice(0, limite), pagos: cantidades.slice(0, limite), totales,
    siguiente: filas.length > limite || cantidades.length > limite };
}
