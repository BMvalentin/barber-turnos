import { formatearCentavos } from "@/lib/finanzas/moneda";
import { porcentaje, porcentajeTexto, cero } from "./dinero";
import type { DatosMetricas, OpcionesMetricas } from "./dashboard";
import type { FiltrosMetricas } from "./periodos";

export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function generarHallazgos(datos: DatosMetricas, filtros: FiltrosMetricas, opciones: OpcionesMetricas) {
  const hallazgos: { prioridad: number; texto: string }[] = [];
  const dinero = (valor: bigint) => formatearCentavos(valor, filtros.moneda);
  const comparar = (nombre: string, actual: bigint, anterior: bigint, prioridad: number) => {
    const cambio = actual - anterior;
    if (cambio === cero) return;
    const porcentajeCambio = porcentaje(cambio, anterior);
    hallazgos.push({ prioridad, texto: `${nombre} ${cambio > cero ? "subió" : "bajó"} ${dinero(cambio > cero ? cambio : -cambio)}${porcentajeCambio !== null ? ` (${porcentajeTexto(Math.abs(porcentajeCambio))})` : ""} frente a ${dinero(anterior)} del período comparable.` });
  };
  const fin = datos.finanzas;
  if (fin) {
    if (fin.anterior) {
      comparar("El ingreso registrado", fin.actualComparable.tipos.INGRESO.total, fin.anterior.tipos.INGRESO.total, 9);
      comparar("El gasto registrado", fin.actualComparable.tipos.EGRESO.total, fin.anterior.tipos.EGRESO.total, 8);
      if (filtros.vista === "resultados") comparar("El resultado de caja", fin.actualComparable.neto, fin.anterior.neto, 10);
      const anteriores = new Map(fin.categoriasPrevias.filter((x) => x.tipo === "EGRESO").map((x) => [x.id, x.importe]));
      const crecimiento = fin.categoriasComparables.filter((x) => x.tipo === "EGRESO").map((x) => ({
        nombre: x.nombre, crecimiento: x.importe - (anteriores.get(x.id) ?? cero),
      })).sort((a, b) => a.crecimiento > b.crecimiento ? -1 : a.crecimiento < b.crecimiento ? 1 : 0)[0];
      if (crecimiento && crecimiento.crecimiento > cero) hallazgos.push({
        prioridad: 8, texto: `${crecimiento.nombre} registró el mayor aumento de egresos por categoría (${dinero(crecimiento.crecimiento)} respecto del período comparable).`,
      });
    }
    const medio = fin.medios.find((x) => x.tipo === (filtros.vista === "egresos" ? "EGRESO" : "INGRESO"));
    if (medio) hallazgos.push({ prioridad: 6, texto: `${medio.nombre} fue el medio con mayor importe en ${medio.tipo === "INGRESO" ? "ingresos" : "egresos"} (${dinero(medio.importe)}).` });
    if (fin.actual.negativos) hallazgos.push({ prioridad: 7, texto: `La caja registró un resultado negativo en ${fin.actual.negativos} de ${fin.actual.dias} días.` });
  }
  if (datos.agenda?.turnos) {
    const destacado = datos.agenda.servicios[0];
    if (destacado) hallazgos.push({ prioridad: 10, texto: `${destacado.nombre} fue el servicio más solicitado (${destacado.turnos} de ${datos.agenda.turnos} turnos).` });
    let mejor = { dia: 0, hora: 0, cantidad: 0 };
    datos.agenda.mapa.forEach((horas, dia) => horas.forEach((cantidad, hora) => {
      if (cantidad > mejor.cantidad) mejor = { dia, hora, cantidad };
    }));
    if (mejor.cantidad) hallazgos.push({ prioridad: 8, texto: `La franja con más demanda registrada fue ${DIAS[mejor.dia]} a las ${mejor.hora}:00 (${mejor.cantidad} turnos).` });
    const top = datos.atribucion?.grupos.filter((x) => x.grupo === "servicio" && x.cobrado > cero)
      .sort((a, b) => a.cobrado > b.cobrado ? -1 : a.cobrado < b.cobrado ? 1 : 0)[0];
    if (top) hallazgos.push({ prioridad: 9, texto: `${opciones.servicios.find((s) => s.id === top.id)?.nombre ?? "Un servicio histórico"} concentró el mayor importe en cobros atribuidos (${dinero(top.cobrado)}).` });
  }
  const actualTicket = datos.actualComparable?.total?.ticket;
  const anteriorTicket = datos.previa?.total?.ticket;
  if (actualTicket != null && anteriorTicket != null) comparar("El ticket de servicios totalmente cobrados", actualTicket, anteriorTicket, 7);
  if (datos.rendimiento?.actual.length) {
    const totales = new Map<string, { nombre: string; cantidad: number }>();
    for (const fila of datos.rendimiento.actual) {
      totales.set(fila.id, { nombre: fila.nombre, cantidad: (totales.get(fila.id)?.cantidad ?? 0) + fila.completados });
    }
    const mejor = [...totales.values()].sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre))[0];
    hallazgos.push({ prioridad: 8, texto: `${mejor.nombre} registra la mayor cantidad de servicios realizados (${mejor.cantidad}) en este período.` });
  }
  if (datos.nomina && datos.nomina.totales.pendiente > cero) hallazgos.push({
    prioridad: 11, texto: `Al día de hoy quedan ${formatearCentavos(datos.nomina.totales.pendiente, "ARS")} pendientes en ${datos.nomina.cantidades.pendiente} liquidaciones.`,
  });
  return hallazgos.sort((a, b) => b.prioridad - a.prioridad).slice(0, 3).map((x) => x.texto);
}
