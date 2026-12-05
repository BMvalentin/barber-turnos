import Link from "next/link";
import { type FiltrosMetricas } from "@/lib/metricas/periodos";
import { urlMetricas, type DatosMetricas, type OpcionesMetricas } from "@/lib/metricas/dashboard";
import { dividir, porcentajeTexto } from "@/lib/metricas/dinero";
import { DIAS } from "@/lib/metricas/hallazgos";
import { BarrasRanking, datoMonetario, GraficoConDatos, Indicadores, SeccionMetricas, TablaMetricas } from "./BloquesMetricas";

const cantidad = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

export default function AgendaMetricas({ datos, filtros, opciones }: { datos: DatosMetricas; filtros: FiltrosMetricas; opciones: OpcionesMetricas }) {
  const agenda = datos.agenda;
  if (!agenda) return null;
  const { clientes } = agenda;
  const atribucion = datos.atribucion?.total;
  const servicios = datos.atribucion?.grupos.filter((x) => x.grupo === "servicio" && x.vinculados > 0)
    .map((x) => ({ ...x, nombre: opciones.servicios.find((s) => s.id === x.id)?.nombre ?? "Servicio histórico", importe: x.cobrado }))
    .sort((a, b) => a.importe > b.importe ? -1 : a.importe < b.importe ? 1 : 0) ?? [];
  const horas = Array.from({ length: 24 }, (_, i) => i).filter((hora) => agenda.mapa.some((fila) => fila[hora] > 0));
  const maximo = Math.max(1, ...agenda.mapa.flat());
  const demandaDia = agenda.mapa.map((fila, dia) => ({ id: String(dia), nombre: DIAS[dia], importe: BigInt(fila.reduce((a, b) => a + b, 0)) }))
    .sort((a, b) => Number(b.importe - a.importe));
  const detalle = (servicio: string) => urlMetricas(filtros, { servicio, detalle: "agenda", pagina: undefined, dia: undefined }) + "#detalle-metricas";

  return <>
    <Indicadores items={[
      { nombre: "Turnos", valor: String(agenda.turnos), pie: "Por horario del servicio" },
      { nombre: "Servicios realizados", valor: String(agenda.completados) },
      { nombre: "Turnos cancelados", valor: String(agenda.cancelados) },
      { nombre: "Tasa de cancelación", valor: porcentajeTexto(agenda.tasa) },
    ]} />
    <div className="grid min-w-0 gap-3 lg:grid-cols-[3fr_2fr]">
      <SeccionMetricas titulo="Demanda por día y hora" descripcion="Turnos registrados en hora de Buenos Aires. Incluye cancelaciones.">
        <TablaMetricas titulo="Mapa de calor de turnos" columnas={[{ titulo: "Día" }, ...horas.map((hora) => ({ titulo: `${hora}:00`, numerica: true }))]}
          filas={horas.length ? agenda.mapa.map((fila, dia) => [
            DIAS[dia], ...horas.map((hora) => <span key={hora} className="inline-flex min-w-7 justify-end rounded px-1.5 py-0.5"
              style={{ background: fila[hora] ? `color-mix(in srgb, var(--page-primary) ${Math.round(10 + 33 * fila[hora] / maximo)}%, transparent)` : undefined }}>
              {fila[hora]}
            </span>),
          ]) : []} />
      </SeccionMetricas>
      <BarrasRanking titulo="Turnos por día de la semana" filas={agenda.turnos ? demandaDia : []} />
    </div>
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      <BarrasRanking titulo="Servicios más solicitados" filas={agenda.servicios.map((x) => ({ ...x, importe: BigInt(x.turnos) }))} href={detalle} />
      <SeccionMetricas titulo="Servicios realizados y demanda baja">
        <TablaMetricas titulo="Ranking por servicios" columnas={[{ titulo: "Servicio" }, { titulo: "Turnos", numerica: true }, { titulo: "Realizados", numerica: true }]}
          filas={[...agenda.servicios].reverse().map((x) => [<Link key={x.id} href={detalle(x.id)} className="underline">{x.nombre}</Link>, x.turnos, x.completados])} />
        {!!agenda.sinDemanda.length && <p className="text-sm">Servicios activos sin turnos registrados: {agenda.sinDemanda.join(", ")}.</p>}
      </SeccionMetricas>
    </div>
    <SeccionMetricas titulo="Clientes y visitas" descripcion={`${clientes.visitasSinIdentificar} visitas completadas sin identidad verificable. Nuevo significa primera visita completada registrada.`}>
      <Indicadores items={[
        { nombre: "Clientes identificados", valor: String(clientes.cantidad) },
        { nombre: "Clientes nuevos", valor: String(clientes.nuevos) },
        { nombre: "Clientes recurrentes", valor: String(clientes.recurrentes) },
        { nombre: "Visitas por cliente", valor: clientes.frecuencia === null ? "—" : cantidad.format(clientes.frecuencia) },
      ]} />
    </SeccionMetricas>
    <GraficoConDatos titulo="Evolución mensual de demanda y clientes"
      datos={{ puntos: agenda.meses.map((m) => ({ etiqueta: m.mes, a: m.turnos, b: m.clientes })), nombreA: "Turnos", nombreB: "Clientes identificados", estilo: "linea" }}
      tabla={<TablaMetricas titulo="Demanda mensual" columnas={[{ titulo: "Mes" }, { titulo: "Turnos" }, { titulo: "Realizados" }, { titulo: "Clientes identificados" }]}
        filas={agenda.meses.map((m) => [m.mes, m.turnos, m.completados, m.clientes])} />} />
    <SeccionMetricas titulo="Cobros atribuibles"
      descripcion={atribucion
        ? `${atribucion.vinculados} turnos con movimientos vinculados en las fechas de cobro y ${atribucion.cubiertos} de ${atribucion.cohorte} servicios realizados con evidencia de cobro para el ticket.`
        : "Los cobros atribuidos a Agenda están disponibles en ARS."}>
      {atribucion && <Indicadores items={[
        { nombre: "Cobros atribuidos", valor: atribucion.vinculados ? datoMonetario(atribucion.cobrado, "ARS") : "—" },
        { nombre: "Neto de cobros atribuidos", valor: atribucion.vinculados ? datoMonetario(atribucion.neto, "ARS") : "—" },
        { nombre: "Ticket por servicio totalmente cobrado", valor: datoMonetario(atribucion.ticket, "ARS"), pie: `${atribucion.tickets} servicios verificados` },
        { nombre: "Neto de clientes identificados", valor: atribucion.clientes ? datoMonetario(atribucion.ingresoClientes, "ARS") : "—", pie: `${atribucion.clientes} clientes vinculados` },
        { nombre: "Neto por cliente identificado", valor: datoMonetario(dividir(atribucion.ingresoClientes, atribucion.clientes), "ARS"), pie: `${atribucion.clientes} clientes vinculados` },
      ]} />}
      {datos.atribucion && !datos.atribucion.ticketDisponible && <p className="text-sm">El ticket completo requiere quitar los filtros de Caja por categoría, medio, origen y tipo.</p>}
    </SeccionMetricas>
    {atribucion && <BarrasRanking titulo="Cobros por servicio" filas={servicios} moneda="ARS"
      href={(servicio) => urlMetricas(filtros, { servicio, detalle: "caja", origen: "TURNO", tipo: "INGRESO", pagina: undefined, dia: undefined }) + "#detalle-metricas"} />}
  </>;
}
