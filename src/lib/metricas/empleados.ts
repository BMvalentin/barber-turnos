import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { centavos, cero } from "./dinero";
import { condicionesTurnos, entreFechas, mesTurno, type NumeroSql } from "./consultas";
import { periodoHistorico, type FiltrosMetricas, type RangoMetricas } from "./periodos";

type TipoEconomico = "emitido" | "pagado" | "adelanto" | "comision" | "pendiente";
type FilaEmpleado = { id: string; mes: string; tipo: TipoEconomico; importe: NumeroSql | null; operaciones: NumeroSql };
const mesPago = Prisma.sql`DATE_FORMAT(DATE_SUB(p.fecha, INTERVAL 3 HOUR),'%Y-%m')`;
const mesEmision = Prisma.sql`DATE_FORMAT(DATE_SUB(l.emitidaEn, INTERVAL 3 HOUR),'%Y-%m')`;
const mesComision = Prisma.sql`DATE_FORMAT(DATE_SUB(c.fecha, INTERVAL 3 HOUR),'%Y-%m')`;

export async function consultarEconomiaEquipo(filtros: FiltrosMetricas, rango: RangoMetricas, incluirPendiente = true) {
  const e = filtros.empleado;
  const porPago = Prisma.join([
    ...entreFechas(Prisma.sql`p.fecha`, rango), Prisma.sql`p.anuladoEn IS NULL`,
    ...(e ? [Prisma.sql`p.empleadoId = ${e}`] : []),
  ], " AND ");
  const porEmision = Prisma.join([
    ...entreFechas(Prisma.sql`l.emitidaEn`, rango), Prisma.sql`l.estado <> 'ANULADA'`,
    ...(e ? [Prisma.sql`l.empleadoId = ${e}`] : []),
  ], " AND ");
  const porComision = Prisma.join([
    ...entreFechas(Prisma.sql`c.fecha`, rango), Prisma.sql`c.anuladaEn IS NULL AND c.liquidacionId IS NOT NULL`,
    ...(e ? [Prisma.sql`c.empleadoId = ${e}`] : []),
  ], " AND ");

  const filas = await prisma.$queryRaw<FilaEmpleado[]>(Prisma.sql`
    SELECT l.empleadoId AS id, ${mesEmision} AS mes, 'emitido' AS tipo, SUM(l.total) AS importe, COUNT(*) AS operaciones
      FROM liquidacion_empleado l WHERE ${porEmision} GROUP BY l.empleadoId, mes
    UNION ALL
    SELECT p.empleadoId, ${mesPago}, IF(p.liquidacionId IS NULL, 'adelanto', 'pagado') AS tipo, SUM(p.importe), COUNT(*)
      FROM pago_empleado p WHERE ${porPago} GROUP BY p.empleadoId, ${mesPago}, tipo
    UNION ALL
    SELECT c.empleadoId, ${mesComision}, 'comision', SUM(c.importe), COUNT(*)
      FROM comision_turno c INNER JOIN liquidacion_empleado l ON l.id = c.liquidacionId AND l.estado <> 'ANULADA'
      WHERE ${porComision} GROUP BY c.empleadoId, ${mesComision}
    ${incluirPendiente ? Prisma.sql`UNION ALL
      SELECT l.empleadoId, '', 'pendiente', SUM(l.total - l.pagado - l.aplicado), COUNT(*)
      FROM liquidacion_empleado l WHERE l.estado IN ('PENDIENTE', 'PARCIAL')
        ${e ? Prisma.sql`AND l.empleadoId = ${e}` : Prisma.empty} GROUP BY l.empleadoId` : Prisma.empty}`);
  const totales = { emitido: cero, pagado: cero, adelanto: cero, comision: cero, pendiente: cero };
  const cantidades = { emitido: 0, pagado: 0, adelanto: 0, comision: 0, pendiente: 0 };
  return {
    totales, cantidades, filas: filas.map((fila) => {
      const importe = centavos(fila.importe);
      const cantidad = Number(fila.operaciones);
      totales[fila.tipo] += importe;
      cantidades[fila.tipo] += cantidad;
      return { ...fila, importe, operaciones: cantidad };
    }),
  };
}

export async function consultarRendimientoAgenda(filtros: FiltrosMetricas) {
  const rango = filtros.rango;
  const historico = periodoHistorico(filtros);
  const [actual, mensual] = await Promise.all([
    prisma.$queryRaw<{ id: string; nombre: string; servicio: string; completados: NumeroSql }[]>(Prisma.sql`
      SELECT t.barberoId AS id, COALESCE(b.nombre, 'Profesional histórico') AS nombre,
        COALESCE(s.nombre, 'Servicio histórico') AS servicio, COUNT(*) AS completados
      FROM turno t LEFT JOIN barbero b ON b.id = t.barberoId LEFT JOIN servicio s ON s.id = t.servicioId
      WHERE t.estado = 'COMPLETADO' AND ${condicionesTurnos(filtros, rango)}
      GROUP BY t.barberoId, b.nombre, t.servicioId, s.nombre ORDER BY completados DESC`),
    prisma.$queryRaw<{ id: string; mes: string; completados: NumeroSql }[]>(Prisma.sql`
      SELECT t.barberoId AS id, ${mesTurno} AS mes, COUNT(*) AS completados
      FROM turno t WHERE t.estado = 'COMPLETADO' AND ${condicionesTurnos(filtros, historico)}
      GROUP BY t.barberoId, ${mesTurno} ORDER BY mes`),
  ]);
  return {
    actual: actual.map((x) => ({ ...x, completados: Number(x.completados) })),
    mensual: mensual.map((x) => ({ ...x, completados: Number(x.completados) })),
  };
}
