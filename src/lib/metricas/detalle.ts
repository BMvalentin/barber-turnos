import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { centavos } from "./dinero";
import { condicionesCaja, condicionesTurnos, entreFechas, type NumeroSql } from "./consultas";
import type { FiltrosMetricas } from "./periodos";

type Fila = { id: string; fecha: Date; nombre: string; clase: string; importe: NumeroSql | null; medio: string | null };

export async function consultarDetalle(filtros: FiltrosMetricas) {
  if (!filtros.detalle || (filtros.dia && (filtros.dia < filtros.rango.desde || filtros.dia > filtros.rango.hasta))) return null;
  const rango = filtros.dia ? { desde: filtros.dia, hasta: filtros.dia } : filtros.rango;
  const limite = 20;
  const paginar = Prisma.sql`LIMIT ${limite + 1} OFFSET ${(filtros.pagina - 1) * limite}`;
  const filas = filtros.detalle === "agenda"
    ? await prisma.$queryRaw<Fila[]>(Prisma.sql`
      SELECT t.id, t.horarioReservado AS fecha, COALESCE(s.nombre, 'Servicio histórico') AS nombre, t.estado AS clase,
        NULL AS importe, NULL AS medio FROM turno t LEFT JOIN servicio s ON t.servicioId = s.id
      WHERE ${condicionesTurnos(filtros, rango)} ORDER BY fecha DESC, t.id DESC ${paginar}`)
    : filtros.detalle === "pagos"
      ? await prisma.$queryRaw<Fila[]>(Prisma.sql`
        SELECT p.id, p.fecha, COALESCE(b.nombre, 'Profesional histórico') AS nombre,
          IF(p.liquidacionId IS NULL, 'Adelanto','Pago') AS clase, p.importe, f.nombre AS medio
        FROM pago_empleado p LEFT JOIN barbero b ON p.empleadoId = b.id LEFT JOIN medio_financiero f ON f.id = p.medioId
        WHERE ${Prisma.join(entreFechas(Prisma.sql`p.fecha`, rango), " AND ")} AND p.anuladoEn IS NULL
        ${filtros.empleado ? Prisma.sql`AND p.empleadoId = ${filtros.empleado}` : Prisma.empty}
        ORDER BY p.fecha DESC, p.id DESC ${paginar}`)
      : await prisma.$queryRaw<Fila[]>(Prisma.sql`
        SELECT m.id, m.fecha, m.descripcion AS nombre, m.tipo AS clase, m.centavos AS importe, f.nombre AS medio
        FROM movimiento m LEFT JOIN medio_financiero f ON f.id = m.medioId
        WHERE ${condicionesCaja(filtros, rango)} ORDER BY m.fecha DESC, m.id DESC ${paginar}`);
  return { filas: filas.slice(0, limite).map((fila) => ({ ...fila, importe: fila.importe === null ? null : centavos(fila.importe) })),
    siguiente: filas.length > limite, moneda: filtros.detalle === "pagos" ? "ARS" : filtros.moneda };
}
