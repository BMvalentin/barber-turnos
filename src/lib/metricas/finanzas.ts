import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { desplazarFecha } from "@/lib/finanzas/fechas";
import { centavos, cero, dividir, porcentaje } from "./dinero";
import { condicionesCaja, diaMovimiento, type NumeroSql } from "./consultas";
import { diasCalendario, inicioSemana, moverMes, periodoHistorico, type FiltrosMetricas, type RangoMetricas } from "./periodos";

type Tipo = "INGRESO" | "EGRESO";
type FilaDiaria = { fecha: string; tipo: Tipo; importe: NumeroSql; operaciones: NumeroSql; maximo: NumeroSql };
type FilaDimension = { id: string; nombre: string; tipo: Tipo; importe: NumeroSql; operaciones: NumeroSql };
export type DimensionFinanciera = { id: string; nombre: string; tipo: Tipo; importe: bigint; operaciones: number };
export type SerieFinanciera = { fecha: string; ingresos: bigint; egresos: bigint; neto: bigint; acumulado: bigint };
const origenes: Record<string, string> = { MANUAL: "Carga directa", TURNO: "Turnos", LIQUIDACION: "Liquidaciones" };

async function consultarDiaria(filtros: FiltrosMetricas, rango: RangoMetricas) {
  return prisma.$queryRaw<FilaDiaria[]>(Prisma.sql`
    SELECT ${diaMovimiento} AS fecha, m.tipo, SUM(m.centavos) AS importe,
      COUNT(*) AS operaciones, MAX(m.centavos) AS maximo
    FROM movimiento m WHERE ${condicionesCaja(filtros, rango)}
    GROUP BY ${diaMovimiento}, m.tipo ORDER BY fecha`);
}

const dimensiones = {
  categoria: { id: Prisma.sql`m.categoriaId`, tabla: Prisma.sql`categoria_movimiento` },
  medio: { id: Prisma.sql`m.medioId`, tabla: Prisma.sql`medio_financiero` },
};

async function consultarDimension(filtros: FiltrosMetricas, rango: RangoMetricas, dimension: keyof typeof dimensiones | "origen") {
  const where = condicionesCaja(filtros, rango);
  const origen = dimension === "origen";
  const id = origen ? Prisma.sql`m.origen` : dimensiones[dimension].id;
  const filas = origen ? await prisma.$queryRaw<FilaDimension[]>(Prisma.sql`
    SELECT ${id} AS id, ${id} AS nombre, m.tipo, SUM(m.centavos) AS importe, COUNT(*) AS operaciones
    FROM movimiento m WHERE ${where} GROUP BY ${id}, m.tipo ORDER BY importe DESC`)
    : await prisma.$queryRaw<FilaDimension[]>(Prisma.sql`
      SELECT resumen.*, COALESCE(d.nombre, 'Sin nombre') AS nombre
      FROM (SELECT ${id} AS id, m.tipo, SUM(m.centavos) AS importe, COUNT(*) AS operaciones
        FROM movimiento m WHERE ${where} GROUP BY ${id}, m.tipo) resumen
      LEFT JOIN ${dimensiones[dimension].tabla} d ON d.id = resumen.id
      ORDER BY resumen.importe DESC, resumen.id`);
  return filas.map((fila): DimensionFinanciera => ({
    ...fila, nombre: origenes[fila.nombre] ?? fila.nombre, importe: centavos(fila.importe), operaciones: Number(fila.operaciones),
  }));
}

export function calcularFinanzas(filas: FilaDiaria[], rango: RangoMetricas) {
  const dias = diasCalendario(rango);
  const diario = new Map<string, { ingresos: bigint; egresos: bigint }>();
  const tipos = {
    INGRESO: { total: cero, cantidad: 0, maximo: cero, activos: 0, mejor: null as { fecha: string; importe: bigint } | null },
    EGRESO: { total: cero, cantidad: 0, maximo: cero, activos: 0, mejor: null as { fecha: string; importe: bigint } | null },
  };
  for (const fila of filas) {
    const tipo = tipos[fila.tipo];
    const importe = centavos(fila.importe);
    tipo.total += importe;
    tipo.cantidad += Number(fila.operaciones);
    const maximo = centavos(fila.maximo);
    if (maximo > tipo.maximo) tipo.maximo = maximo;
    tipo.activos++;
    if (!tipo.mejor || importe > tipo.mejor.importe) tipo.mejor = { fecha: fila.fecha, importe };
    const dia = diario.get(fila.fecha) ?? { ingresos: cero, egresos: cero };
    dia[fila.tipo === "INGRESO" ? "ingresos" : "egresos"] = importe;
    diario.set(fila.fecha, dia);
  }
  let acumulado = cero;
  const serie = Array.from({ length: dias }, (_, i): SerieFinanciera => {
    const fecha = desplazarFecha(rango.desde, i);
    const { ingresos, egresos } = diario.get(fecha) ?? { ingresos: cero, egresos: cero };
    const neto = ingresos - egresos;
    acumulado += neto;
    return { fecha, ingresos, egresos, neto, acumulado };
  });
  const neto = tipos.INGRESO.total - tipos.EGRESO.total;
  return {
    tipos, neto, dias, diasActivos: diario.size, serie,
    operaciones: tipos.INGRESO.cantidad + tipos.EGRESO.cantidad,
    positivos: serie.filter((fila) => fila.neto > cero).length,
    negativos: serie.filter((fila) => fila.neto < cero).length,
    margen: porcentaje(neto, tipos.INGRESO.total),
    relacion: porcentaje(tipos.EGRESO.total, tipos.INGRESO.total),
  };
}

export function agruparSerie(serie: SerieFinanciera[], nivel: FiltrosMetricas["nivel"]) {
  if (nivel === "dia") return serie;
  const grupos = new Map<string, SerieFinanciera>();
  for (const dia of serie) {
    const fecha = nivel === "semana" ? inicioSemana(dia.fecha) : dia.fecha.slice(0, 7);
    const grupo = grupos.get(fecha) ?? { fecha, ingresos: cero, egresos: cero, neto: cero, acumulado: cero };
    grupo.ingresos += dia.ingresos;
    grupo.egresos += dia.egresos;
    grupo.neto += dia.neto;
    grupo.acumulado = dia.acumulado;
    grupos.set(fecha, grupo);
  }
  return [...grupos.values()];
}

export function calcularProyeccion(filtros: FiltrosMetricas, actual: ReturnType<typeof calcularFinanzas>) {
  if (filtros.rango.desde !== filtros.mesActual || filtros.rango.hasta !== filtros.hoy || actual.dias < 7 || actual.diasActivos < 3) return null;
  const diasMes = diasCalendario({ desde: filtros.mesActual, hasta: desplazarFecha(moverMes(filtros.mesActual, 1), -1) });
  const ingresos = dividir(actual.tipos.INGRESO.total * BigInt(diasMes), actual.dias) ?? cero;
  const egresos = dividir(actual.tipos.EGRESO.total * BigInt(diasMes), actual.dias) ?? cero;
  return { ingresos, egresos, neto: ingresos - egresos };
}

async function ajustesCaja(filtros: FiltrosMetricas) {
  const filas = await prisma.$queryRaw<{ nombre: string; importe: NumeroSql; operaciones: NumeroSql }[]>(Prisma.sql`
    SELECT CASE WHEN e.id LIKE 'mp-reversion:%' AND e.descripcion = 'Contracargo de Mercado Pago' THEN 'Contracargos'
      WHEN e.id LIKE 'mp-reversion:%' THEN 'Devoluciones'
      ELSE 'Reversiones y correcciones' END AS nombre,
      SUM(m.centavos) AS importe, COUNT(*) AS operaciones
    FROM movimiento m INNER JOIN evento_financiero e ON e.movimientoId = m.id
    WHERE ${condicionesCaja(filtros, filtros.rango)} AND e.reversaDe IS NOT NULL
    GROUP BY nombre ORDER BY importe DESC`);
  return filas.map((fila) => ({ ...fila, importe: centavos(fila.importe), operaciones: Number(fila.operaciones) }));
}

export async function consultarFinanzas(filtros: FiltrosMetricas) {
  const { rango, previo, comparable, vista } = filtros;
  const consultarDistribucion = vista !== "resultados";
  const rangoHistorico = periodoHistorico(filtros);
  const [filas, anteriores, historico, categorias, medios, origen, categoriasPrevias, ajustes] = await Promise.all([
    consultarDiaria(filtros, rango),
    previo ? consultarDiaria(filtros, previo) : null,
    consultarDiaria(filtros, rangoHistorico),
    consultarDistribucion ? consultarDimension(filtros, rango, "categoria") : [],
    consultarDistribucion ? consultarDimension(filtros, rango, "medio") : [],
    consultarDistribucion ? consultarDimension(filtros, rango, "origen") : [],
    previo && (vista === "resumen" || vista === "egresos") ? consultarDimension(filtros, previo, "categoria") : [],
    vista === "egresos" ? ajustesCaja(filtros) : [],
  ]);
  const actual = calcularFinanzas(filas, rango);
  const anterior = previo && anteriores ? calcularFinanzas(anteriores, previo) : null;
  const actualComparable = comparable.hasta === rango.hasta ? actual : calcularFinanzas(filas.filter((fila) => fila.fecha <= comparable.hasta), comparable);
  const categoriasComparables = previo && comparable.hasta !== rango.hasta && (vista === "resumen" || vista === "egresos")
    ? await consultarDimension(filtros, comparable, "categoria") : categorias;
  return {
    actual, anterior, actualComparable, categorias, medios, origen, categoriasPrevias, categoriasComparables, ajustes,
    evolucion: agruparSerie(actual.serie, filtros.nivel),
    mensual: agruparSerie(calcularFinanzas(historico, rangoHistorico).serie, "mes"),
    proyeccion: calcularProyeccion(filtros, actual),
  };
}
