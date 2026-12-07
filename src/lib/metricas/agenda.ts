import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { rangoFinanciero } from "@/lib/finanzas/fechas";
import { condicionesTurnos, mesTurno, type NumeroSql } from "./consultas";
import { periodoHistorico, type FiltrosMetricas } from "./periodos";

type FilaAgenda = {
  grupo: "estado" | "servicio" | "franja"; servicioId: string | null; estado: string | null;
  dia: NumeroSql | null; hora: NumeroSql | null; cantidad: NumeroSql; realizados: NumeroSql | null;
};

async function consultarClientes(filtros: FiltrosMetricas) {
  const { gte } = rangoFinanciero(filtros.rango.desde);
  const [fila] = await prisma.$queryRaw<{ cantidad: NumeroSql; visitas: NumeroSql; recurrentes: NumeroSql | null }[]>(Prisma.sql`
    WITH clientes AS (
      SELECT t.userId, COUNT(*) AS visitas FROM turno t
      INNER JOIN \`user\` u ON u.id = t.userId AND u.esInvitado = FALSE AND u.role IN ('USER', 'ADMIN', 'EMPLEADO')
      WHERE t.estado = 'COMPLETADO' AND ${condicionesTurnos(filtros, filtros.rango)}
      GROUP BY t.userId
    )
    SELECT COUNT(*) AS cantidad, COALESCE(SUM(c.visitas), 0) AS visitas,
      SUM(EXISTS (SELECT 1 FROM turno h WHERE h.userId = c.userId
        AND h.estado = 'COMPLETADO' AND h.horarioReservado < ${gte})) AS recurrentes
    FROM clientes c`);
  const cantidad = Number(fila?.cantidad ?? 0);
  const visitas = Number(fila?.visitas ?? 0);
  const recurrentes = Number(fila?.recurrentes ?? 0);
  return { cantidad, visitas, recurrentes, nuevos: cantidad - recurrentes, frecuencia: cantidad ? visitas / cantidad : null };
}

export async function consultarAgenda(filtros: FiltrosMetricas) {
  const historico = periodoHistorico(filtros);
  const [filas, clientes, meses, catalogo] = await Promise.all([
    prisma.$queryRaw<FilaAgenda[]>(Prisma.sql`
      WITH periodo AS (
        SELECT t.servicioId, t.estado, DATE_SUB(t.horarioReservado, INTERVAL 3 HOUR) AS horaLocal
        FROM turno t WHERE ${condicionesTurnos(filtros, filtros.rango)}
      )
      SELECT 'estado' AS grupo, NULL AS servicioId, estado, NULL AS dia, NULL AS hora, COUNT(*) AS cantidad, NULL AS realizados
        FROM periodo GROUP BY estado
      UNION ALL
      SELECT 'servicio', servicioId, NULL, NULL, NULL, COUNT(*), SUM(estado = 'COMPLETADO')
        FROM periodo GROUP BY servicioId
      UNION ALL
      SELECT 'franja', NULL, NULL, WEEKDAY(horaLocal), HOUR(horaLocal), COUNT(*), NULL
        FROM periodo GROUP BY WEEKDAY(horaLocal), HOUR(horaLocal)`),
    consultarClientes(filtros),
    prisma.$queryRaw<{ mes: string; turnos: NumeroSql; completados: NumeroSql; clientes: NumeroSql }[]>(Prisma.sql`
      SELECT ${mesTurno} AS mes, COUNT(*) AS turnos, SUM(t.estado = 'COMPLETADO') AS completados,
        COUNT(DISTINCT CASE WHEN t.estado = 'COMPLETADO' AND u.esInvitado = FALSE AND u.role IN ('USER', 'ADMIN', 'EMPLEADO') THEN u.id END) AS clientes
      FROM turno t LEFT JOIN \`user\` u ON u.id = t.userId
      WHERE ${condicionesTurnos(filtros, historico)} GROUP BY ${mesTurno} ORDER BY mes`),
    prisma.servicio.findMany({ where: { id: filtros.servicio }, select: { id: true, nombre: true, estado: true }, orderBy: { nombre: "asc" } }),
  ]);
  const nombres = new Map(catalogo.map((s) => [s.id, s.nombre]));
  const servicio = new Map<string, { id: string; nombre: string; turnos: number; completados: number }>();
  const mapa = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  let turnos = 0, completados = 0, cancelados = 0;
  for (const fila of filas) {
    const n = Number(fila.cantidad);
    if (fila.grupo === "estado") {
      turnos += n;
      if (fila.estado === "COMPLETADO") completados = n;
      if (fila.estado === "CANCELADO") cancelados = n;
    } else if (fila.grupo === "servicio" && fila.servicioId) {
      servicio.set(fila.servicioId, { id: fila.servicioId, nombre: nombres.get(fila.servicioId) ?? "Servicio histórico", turnos: n, completados: Number(fila.realizados) });
    } else if (fila.grupo === "franja" && fila.dia !== null && fila.hora !== null) {
      mapa[Number(fila.dia)][Number(fila.hora)] = n;
    }
  }
  return {
    turnos, completados, cancelados, tasa: turnos ? (cancelados / turnos) * 100 : null,
    servicios: [...servicio.values()].sort((a, b) => b.turnos - a.turnos || a.nombre.localeCompare(b.nombre)),
    sinDemanda: catalogo.filter((s) => s.estado && !servicio.has(s.id)).map((s) => s.nombre),
    clientes: { ...clientes, visitasSinIdentificar: completados - clientes.visitas }, mapa,
    meses: meses.map((m) => ({ mes: m.mes, turnos: Number(m.turnos), completados: Number(m.completados), clientes: Number(m.clientes) })),
  };
}
