import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { rangoFinanciero } from "@/lib/finanzas/fechas";
import { centavos, dividir } from "./dinero";
import { condicionesCaja, condicionesTurnos, type NumeroSql } from "./consultas";
import { periodoHistorico, type FiltrosMetricas, type RangoMetricas } from "./periodos";

export async function consultarCobrosMensualesEquipo(filtros: FiltrosMetricas) {
  if (filtros.moneda !== "ARS") return [];
  const mes = Prisma.sql`DATE_FORMAT(DATE_SUB(m.fecha, INTERVAL 3 HOUR), '%Y-%m')`;
  const filas = await prisma.$queryRaw<{ mes: string; ingreso: NumeroSql; neto: NumeroSql }[]>(Prisma.sql`
    SELECT ${mes} AS mes,
      SUM(CASE WHEN m.tipo = 'INGRESO' THEN m.centavos ELSE 0 END) AS ingreso,
      SUM(CASE WHEN m.tipo = 'INGRESO' THEN m.centavos ELSE -m.centavos END) AS neto
    FROM movimiento m
    INNER JOIN evento_financiero e ON e.movimientoId = m.id AND e.integracion = 'COBROS_MOVIMIENTOS'
    INNER JOIN turno t ON t.id = e.referencia
    WHERE m.origen = 'TURNO' AND ${condicionesCaja(filtros, periodoHistorico(filtros))}
    GROUP BY ${mes} ORDER BY mes`);
  return filas.map((fila) => ({ mes: fila.mes, ingreso: centavos(fila.ingreso), neto: centavos(fila.neto) }));
}

type FilaAtribuida = {
  grupo: "total" | "servicio" | "empleado"; id: string | null; cobrado: NumeroSql | null;
  neto: NumeroSql | null; clientes: NumeroSql; ingresoClientes: NumeroSql | null; vinculados: NumeroSql;
  cohorte: NumeroSql; cubiertos: NumeroSql; totalTicket: NumeroSql | null; tickets: NumeroSql;
};

export async function consultarAtribucion(filtros: FiltrosMetricas, rango: RangoMetricas) {
  if (filtros.moneda !== "ARS") return null;
  const { lt } = rangoFinanciero(rango.desde, rango.hasta);
  const ticketDisponible = !filtros.categoria && !filtros.medio && !filtros.origen && !filtros.tipo;

  const filas = await prisma.$queryRaw<FilaAtribuida[]>(Prisma.sql`
    WITH cobros AS (
      SELECT t.id, t.servicioId, t.barberoId,
        CASE WHEN u.esInvitado = FALSE THEN u.id END AS cliente,
        SUM(CASE WHEN m.tipo = 'INGRESO' THEN m.centavos ELSE 0 END) AS cobrado,
        SUM(CASE WHEN m.tipo = 'INGRESO' THEN m.centavos ELSE -m.centavos END) AS neto
      FROM movimiento m
      INNER JOIN evento_financiero e ON e.movimientoId = m.id AND e.integracion = 'COBROS_MOVIMIENTOS'
      INNER JOIN turno t ON t.id = e.referencia
      LEFT JOIN \`user\` u ON u.id = t.userId AND u.role IN ('USER', 'ADMIN', 'EMPLEADO')
      WHERE m.origen = 'TURNO' AND ${condicionesCaja(filtros, rango)}
      GROUP BY t.id, t.servicioId, t.barberoId, cliente
    ), turnosPagados AS (
      SELECT t.id, t.servicioId, t.barberoId, t.precioCongelado * 100 AS requerido, COUNT(m.id) AS vinculos,
        SUM(CASE WHEN m.tipo = 'INGRESO' THEN m.centavos WHEN m.tipo = 'EGRESO' THEN -m.centavos ELSE 0 END) AS neto
      FROM turno t
      ${ticketDisponible ? Prisma.sql`
        LEFT JOIN evento_financiero e ON e.referencia = t.id AND e.integracion = 'COBROS_MOVIMIENTOS'
        LEFT JOIN movimiento m ON m.id = e.movimientoId AND m.origen = 'TURNO'
          AND m.anuladoEn IS NULL AND m.moneda = 'ARS' AND m.fecha < ${lt}
      ` : Prisma.sql`LEFT JOIN movimiento m ON 1 = 0`}
      WHERE t.estado = 'COMPLETADO' AND ${condicionesTurnos(filtros, rango)}
      GROUP BY t.id, t.servicioId, t.barberoId, requerido
    ), cantidades AS (
      SELECT 'total' AS grupo, '' AS id, cobrado, neto, cliente FROM cobros
      UNION ALL SELECT 'servicio', servicioId, cobrado, neto, cliente FROM cobros
      UNION ALL SELECT 'empleado', barberoId, cobrado, neto, cliente FROM cobros
    ), ingresos AS (
      SELECT grupo, id, SUM(cobrado) AS cobrado, SUM(neto) AS neto, COUNT(*) AS vinculados,
        COUNT(DISTINCT cliente) AS clientes, SUM(CASE WHEN cliente IS NOT NULL THEN neto ELSE 0 END) AS ingresoClientes
      FROM cantidades GROUP BY grupo, id
    ), gruposTurnos AS (
      SELECT 'total' AS grupo, '' AS id, requerido, neto, vinculos FROM turnosPagados
      UNION ALL SELECT 'servicio', servicioId, requerido, neto, vinculos FROM turnosPagados
      UNION ALL SELECT 'empleado', barberoId, requerido, neto, vinculos FROM turnosPagados
    ), tickets AS (
      SELECT grupo, id, COUNT(*) AS cohorte, SUM(vinculos > 0) AS cubiertos,
        SUM(CASE WHEN vinculos > 0 AND requerido > 0 AND neto >= requerido THEN neto ELSE 0 END) AS totalTicket,
        SUM(vinculos > 0 AND requerido > 0 AND neto >= requerido) AS tickets
      FROM gruposTurnos GROUP BY grupo, id
    ), claves AS (
      SELECT 'total' AS grupo, '' AS id UNION SELECT grupo, id FROM ingresos UNION SELECT grupo, id FROM tickets
    )
    SELECT c.grupo, c.id, i.cobrado, i.neto, COALESCE(i.clientes, 0) AS clientes,
      i.ingresoClientes, COALESCE(i.vinculados, 0) AS vinculados, COALESCE(p.cohorte, 0) AS cohorte,
      COALESCE(p.cubiertos, 0) AS cubiertos, p.totalTicket, COALESCE(p.tickets, 0) AS tickets
    FROM claves c LEFT JOIN ingresos i ON i.grupo = c.grupo AND i.id = c.id
    LEFT JOIN tickets p ON p.grupo = c.grupo AND p.id = c.id`);
  const grupos = filas.map((fila) => ({
    grupo: fila.grupo, id: fila.id ?? "", cobrado: centavos(fila.cobrado), neto: centavos(fila.neto),
    clientes: Number(fila.clientes), ingresoClientes: centavos(fila.ingresoClientes),
    vinculados: Number(fila.vinculados), cohorte: Number(fila.cohorte),
    cubiertos: Number(fila.cubiertos), tickets: Number(fila.tickets),
    ticket: ticketDisponible ? dividir(centavos(fila.totalTicket), Number(fila.tickets)) : null,
  }));
  return { grupos, ticketDisponible, total: grupos.find((fila) => fila.grupo === "total") };
}
