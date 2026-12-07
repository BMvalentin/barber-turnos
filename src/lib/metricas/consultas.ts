import { Prisma } from "../../../generated/prisma/client";
import { rangoFinanciero } from "@/lib/finanzas/fechas";
import type { FiltrosMetricas, RangoMetricas } from "./periodos";

export type NumeroSql = bigint | number | string | { toFixed: (digitos: number) => string };

// Los DATETIME de Prisma se guardan en UTC. El período admitido empieza en 2010,
// desde cuando Buenos Aires mantiene UTC-03. DATE_SUB funciona sin tablas horarias.
export const diaMovimiento = Prisma.sql`DATE_FORMAT(DATE_SUB(m.fecha, INTERVAL 3 HOUR), '%Y-%m-%d')`;
export const diaTurno = Prisma.sql`DATE_FORMAT(DATE_SUB(t.horarioReservado, INTERVAL 3 HOUR), '%Y-%m-%d')`;
export const mesTurno = Prisma.sql`DATE_FORMAT(DATE_SUB(t.horarioReservado, INTERVAL 3 HOUR), '%Y-%m')`;

export function condicionesCaja(filtros: FiltrosMetricas, rango: RangoMetricas) {
  const condiciones = [
    ...entreFechas(Prisma.sql`m.fecha`, rango), Prisma.sql`m.anuladoEn IS NULL`, Prisma.sql`m.moneda = ${filtros.moneda}`,
  ];
  if (filtros.categoria) condiciones.push(Prisma.sql`m.categoriaId = ${filtros.categoria}`);
  if (filtros.medio) condiciones.push(Prisma.sql`m.medioId = ${filtros.medio}`);
  if (filtros.tipo) condiciones.push(Prisma.sql`m.tipo = ${filtros.tipo}`);
  if (filtros.origen === "AUTOMATICO") condiciones.push(Prisma.sql`m.origen IN ('TURNO', 'LIQUIDACION')`);
  else if (filtros.origen) condiciones.push(Prisma.sql`m.origen = ${filtros.origen}`);

  const empleado = filtros.empleado;
  const servicio = filtros.servicio;
  if (empleado || servicio) {
    const posibles = [Prisma.sql`(m.origen = 'TURNO' AND EXISTS (
        SELECT 1 FROM turno t WHERE t.id = m.referencia
        ${empleado ? Prisma.sql`AND t.barberoId = ${empleado}` : Prisma.empty}
        ${servicio ? Prisma.sql`AND t.servicioId = ${servicio}` : Prisma.empty}
    ))`];
    if (empleado && !servicio) {
      posibles.push(Prisma.sql`(m.origen = 'LIQUIDACION' AND EXISTS (
        SELECT 1 FROM pago_empleado p WHERE p.id = m.referencia AND p.empleadoId = ${empleado}
      ))`);
    }
    condiciones.push(Prisma.sql`(${Prisma.join(posibles, " OR ")})`);
  }

  return Prisma.join(condiciones, " AND ");
}

export function entreFechas(columna: Prisma.Sql, rango: RangoMetricas) {
  const { gte, lt } = rangoFinanciero(rango.desde, rango.hasta);
  return [Prisma.sql`${columna} >= ${gte}`, Prisma.sql`${columna} < ${lt}`];
}

export function condicionesTurnos(filtros: FiltrosMetricas, rango: RangoMetricas, incluirEmpleado = true) {
  const condiciones = entreFechas(Prisma.sql`t.horarioReservado`, rango);
  if (incluirEmpleado && filtros.empleado) condiciones.push(Prisma.sql`t.barberoId = ${filtros.empleado}`);
  if (filtros.servicio) condiciones.push(Prisma.sql`t.servicioId = ${filtros.servicio}`);
  return Prisma.join(condiciones, " AND ");
}
