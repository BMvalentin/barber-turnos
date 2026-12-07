import type { DatosMetricas, OpcionesMetricas } from "./dashboard";
import { cero, porcentaje } from "./dinero";

type ResumenEmpleado = {
  id: string; nombre: string; completados: number; preferidos: { servicio: string; completados: number }[];
  cobrado: bigint; neto: bigint; ticket: bigint | null; vinculados: number; cohorte: number; tickets: number;
  emitido: bigint; pagado: bigint; adelanto: bigint; comision: bigint; pendiente: bigint; liquidaciones: number;
};

export function resumirEquipo(datos: DatosMetricas, opciones: OpcionesMetricas) {
  const trabajadores = new Map<string, ResumenEmpleado>();
  const nombres = new Map(opciones.empleados.map((e) => [e.id, e.nombre]));
  const obtener = (id: string) => {
    const existente = trabajadores.get(id);
    if (existente) return existente;
    const nuevo: ResumenEmpleado = {
      id, nombre: nombres.get(id) ?? "Profesional histórico", completados: 0, preferidos: [],
      cobrado: cero, neto: cero, ticket: null, vinculados: 0, cohorte: 0, tickets: 0,
      emitido: cero, pagado: cero, adelanto: cero, comision: cero, pendiente: cero, liquidaciones: 0,
    };
    trabajadores.set(id, nuevo);
    return nuevo;
  };
  for (const fila of datos.rendimiento?.actual ?? []) {
    const empleado = obtener(fila.id);
    empleado.nombre = fila.nombre;
    empleado.completados += fila.completados;
    empleado.preferidos.push({ servicio: fila.servicio, completados: fila.completados });
  }
  for (const fila of datos.atribucion?.grupos ?? []) if (fila.grupo === "empleado") {
    const empleado = obtener(fila.id);
    empleado.cobrado = fila.cobrado;
    empleado.neto = fila.neto;
    empleado.ticket = fila.ticket;
    empleado.vinculados = fila.vinculados;
    empleado.cohorte = fila.cohorte;
    empleado.tickets = fila.tickets;
  }
  for (const fila of datos.nomina?.filas ?? []) {
    const empleado = obtener(fila.id);
    empleado[fila.tipo] += fila.importe;
    if (fila.tipo === "emitido") empleado.liquidaciones += fila.operaciones;
  }
  return [...trabajadores.values()].sort((a, b) => b.completados - a.completados || a.nombre.localeCompare(b.nombre)).map((fila) => ({
    ...fila, participacion: porcentaje(fila.cobrado, datos.atribucion?.total?.cobrado ?? cero),
  }));
}

export function evolucionEquipo(datos: DatosMetricas) {
  const meses = new Map<string, { mes: string; servicios: number; pagos: bigint; adelantos: bigint }>();
  const obtener = (mes: string) => meses.get(mes) ?? { mes, servicios: 0, pagos: cero, adelantos: cero };
  for (const fila of datos.rendimiento?.mensual ?? []) {
    const mes = obtener(fila.mes);
    mes.servicios += fila.completados;
    meses.set(mes.mes, mes);
  }
  for (const fila of datos.nominaHistorica?.filas ?? []) {
    if (fila.tipo !== "pagado" && fila.tipo !== "adelanto") continue;
    const mes = obtener(fila.mes);
    if (fila.tipo === "pagado") mes.pagos += fila.importe;
    else mes.adelantos += fila.importe;
    meses.set(mes.mes, mes);
  }
  return [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
