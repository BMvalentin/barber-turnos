import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../generated/prisma/client";
import { fechaCivil, periodosFinancieros, rangoFinanciero } from "./fechas";

const idFiltro = z.string().max(191).catch("");
const filtros = z.object({
  desde: fechaCivil.catch(""), hasta: fechaCivil.catch(""), buscar: z.string().trim().max(100).catch(""),
  categoria: idFiltro, medio: idFiltro, actor: idFiltro,
  caja: z.uuid().or(z.literal("")).catch(""),
  tipo: z.enum(["INGRESO", "EGRESO"]).optional().catch(undefined), origen: z.enum(["MANUAL", "TURNO", "LIQUIDACION"]).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10000).catch(1),
});

export async function totalizarMovimientos(where: Prisma.movimientoWhereInput) {
  const grupos = await prisma.movimiento.groupBy({
    by: ["moneda", "tipo"], where: { ...where, anuladoEn: null }, _sum: { centavos: true },
  });
  const totales = new Map<string, { ingreso: bigint; egreso: bigint }>();
  for (const grupo of grupos) {
    const total = totales.get(grupo.moneda) ?? { ingreso: BigInt(0), egreso: BigInt(0) };
    if (grupo.tipo === "INGRESO") total.ingreso += grupo._sum.centavos ?? BigInt(0);
    else total.egreso += grupo._sum.centavos ?? BigInt(0);
    totales.set(grupo.moneda, total);
  }
  return [...totales].map(([moneda, total]) => ({ moneda, ...total, balance: total.ingreso - total.egreso }));
}

export async function resumenPeriodosMovimientos() {
  return Promise.all(periodosFinancieros().map(async ({ nombre, rango }) => ({ nombre, totales: await totalizarMovimientos({ fecha: rango }) })));
}

export async function consultarHistorialMovimientos(entrada: unknown) {
  const consulta = filtros.parse(entrada);
  const where = {
    fecha: rangoFinanciero(consulta.desde || undefined, consulta.hasta || undefined),
    tipo: consulta.tipo, origen: consulta.origen, categoriaId: consulta.categoria || undefined,
    medioId: consulta.medio || undefined, actorId: consulta.actor || undefined, cajaId: consulta.caja || undefined,
    OR: consulta.buscar ? [{ descripcion: { contains: consulta.buscar } }, { observaciones: { contains: consulta.buscar } }] : undefined,
  } satisfies Prisma.movimientoWhereInput;
  const porPagina = 20;
  const [movimientos, cantidad, totales] = await Promise.all([
    prisma.movimiento.findMany({ where, take: porPagina, skip: (consulta.pagina - 1) * porPagina,
      orderBy: [{ fecha: "desc" }, { id: "desc" }], include: { categoria: true, medio: true } }),
    prisma.movimiento.count({ where }),
    totalizarMovimientos(where),
  ]);
  return { cantidad, movimientos, totales, consulta, paginas: Math.max(1, Math.ceil(cantidad / porPagina)) };
}
