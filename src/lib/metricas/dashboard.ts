import { prisma } from "@/lib/prisma";
import { consultarAgenda } from "./agenda";
import { consultarAtribucion, consultarCobrosMensualesEquipo } from "./atribucion";
import { consultarDetalle } from "./detalle";
import { consultarEconomiaEquipo, consultarRendimientoAgenda } from "./empleados";
import { consultarFinanzas } from "./finanzas";
import { periodoHistorico, type FiltrosMetricas } from "./periodos";

export async function opcionesMetricas() {
  const [categorias, medios, empleados, servicios] = await Promise.all([
    prisma.categoria_movimiento.findMany({ select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
    prisma.medio_financiero.findMany({ select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
    prisma.barbero.findMany({
      where: { OR: [
        { usuario: { role: { in: ["ADMIN", "EMPLEADO"] } } },
        { turnos: { some: {} } }, { liquidaciones: { some: {} } }, { pagosEmpleado: { some: {} } },
      ] },
      select: { id: true, nombre: true }, orderBy: { nombre: "asc" },
    }),
    prisma.servicio.findMany({ select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);
  return { categorias, medios, empleados, servicios };
}

export async function obtenerMetricas(filtros: FiltrosMetricas, cargarDetalle = true) {
  const vista = filtros.vista;
  const financieras = vista !== "servicios" && vista !== "empleados";
  const atribuir = vista === "resumen" || vista === "servicios" || vista === "empleados";
  const economia = vista === "resumen" || vista === "empleados";
  const [finanzas, agenda, atribucion, previa, nomina, nominaHistorica, rendimiento, cobrosMensuales, detalle] = await Promise.all([
    financieras ? consultarFinanzas(filtros) : null,
    vista === "servicios" ? consultarAgenda(filtros) : null,
    atribuir ? consultarAtribucion(filtros, filtros.rango) : null,
    atribuir && filtros.previo && vista !== "empleados" ? consultarAtribucion(filtros, filtros.previo) : null,
    economia ? consultarEconomiaEquipo(filtros, filtros.rango) : null,
    vista === "empleados" ? consultarEconomiaEquipo(filtros, periodoHistorico(filtros), false) : null,
    vista === "empleados" ? consultarRendimientoAgenda(filtros) : null,
    vista === "empleados" ? consultarCobrosMensualesEquipo(filtros) : [],
    cargarDetalle ? consultarDetalle(filtros) : null,
  ]);
  const actualComparable = atribuir && filtros.previo && filtros.comparable.hasta !== filtros.rango.hasta
    ? await consultarAtribucion(filtros, filtros.comparable) : atribucion;
  return { finanzas, agenda, atribucion, previa, actualComparable, nomina, nominaHistorica, rendimiento, cobrosMensuales, detalle };
}

export type DatosMetricas = Awaited<ReturnType<typeof obtenerMetricas>>;
export type OpcionesMetricas = Awaited<ReturnType<typeof opcionesMetricas>>;

export function urlMetricas(filtros: FiltrosMetricas, cambios: Record<string, string | undefined> = {}, ruta = "/admin/metricas") {
  const { vista, periodo, mes, desde, hasta, moneda, comparar, categoria, medio, empleado, servicio, tipo, origen, nivel, historial, detalle, dia, pagina } = filtros;
  const valores = {
    vista, periodo, mes, desde, hasta, moneda, comparar, categoria, medio, empleado, servicio, tipo,
    origen, nivel, historial, detalle, dia, pagina: pagina > 1 ? String(pagina) : undefined, ...cambios,
  };
  const params = new URLSearchParams();
  for (const [clave, valor] of Object.entries(valores)) if (valor) params.set(clave, valor);
  return `${ruta}?${params}`;
}
