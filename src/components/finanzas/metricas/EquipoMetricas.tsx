import Link from "next/link";
import { type FiltrosMetricas } from "@/lib/metricas/periodos";
import { urlMetricas, type DatosMetricas, type OpcionesMetricas } from "@/lib/metricas/dashboard";
import { porcentajeTexto } from "@/lib/metricas/dinero";
import { evolucionEquipo, resumirEquipo } from "@/lib/metricas/resumen-equipo";
import { BarrasRanking, datoMonetario, GraficoConDatos, Indicadores, SeccionMetricas, TablaMetricas } from "./BloquesMetricas";

export default function EquipoMetricas({ datos, filtros, opciones }: { datos: DatosMetricas; filtros: FiltrosMetricas; opciones: OpcionesMetricas }) {
  const equipo = resumirEquipo(datos, opciones);
  const meses = evolucionEquipo(datos);
  const operativa = Boolean(datos.rendimiento);
  const nominal = datos.nomina;
  const dinero = (valor: bigint | null) => datoMonetario(valor, "ARS");
  const perfil = (id: string) => urlMetricas(filtros, { empleado: id, detalle: undefined, pagina: undefined });
  const atr = datos.atribucion;
  return <>
    {operativa && <Indicadores items={[
      { nombre: "Servicios realizados", valor: String(equipo.reduce((s, e) => s + e.completados, 0)) },
      { nombre: "Cobros atribuidos", valor: atr?.total?.vinculados ? dinero(atr.total.cobrado) : "—", pie: `${atr?.total?.vinculados ?? 0} turnos vinculados` },
      { nombre: "Ticket por servicio cobrado", valor: dinero(atr?.total?.ticket ?? null), pie: `${atr?.total?.tickets ?? 0} servicios con cobro total; ${atr?.total?.cubiertos ?? 0}/${atr?.total?.cohorte ?? 0} con vínculo` },
    ]} />}
    {nominal && <Indicadores items={[
      { nombre: "Liquidaciones emitidas", valor: dinero(nominal.totales.emitido), pie: `${nominal.cantidades.emitido} liquidaciones` },
      { nombre: "Pagos realizados", valor: dinero(nominal.totales.pagado) },
      { nombre: "Adelantos pagados", valor: dinero(nominal.totales.adelanto) },
      { nombre: "Pendiente hoy", valor: dinero(nominal.totales.pendiente), pie: "Saldo vigente de todas las obligaciones del alcance seleccionado" },
      { nombre: "Comisiones incorporadas", valor: dinero(nominal.totales.comision), pie: "Comisiones de turnos con registro y liquidación vigente" },
    ]} />}
    {operativa && <BarrasRanking titulo="Servicios realizados por profesional" filas={equipo.filter((e) => e.completados > 0).map((e) => ({ id: e.id, nombre: e.nombre, importe: BigInt(e.completados) }))} href={perfil} />}
    <SeccionMetricas titulo={filtros.empleado ? "Detalle individual" : "Comparación entre profesionales"}>
      <TablaMetricas titulo="Rendimiento por profesional"
        columnas={[{ titulo: "Profesional" }, ...(operativa ? [{ titulo: "Servicios" }, { titulo: "Más realizados" }] : []),
          ...(atr ? [{ titulo: "Cobros" }, { titulo: "Participación" }, { titulo: "Ticket" }, { titulo: "Cobertura" }] : []),
          ...(nominal ? [{ titulo: "Emitido" }, { titulo: "Comisiones" }, { titulo: "Pagado" }, { titulo: "Adelantos" }, { titulo: "Pendiente hoy" }] : [])]}
        filas={equipo.map((e) => [
          <Link key={e.id} href={perfil(e.id)} className="underline">{e.nombre}</Link>,
          ...(operativa ? [e.completados, [...e.preferidos].sort((a, b) => b.completados - a.completados).slice(0, 3).map((x) => `${x.servicio} (${x.completados})`).join(", ") || "—"] : []),
          ...(atr ? [e.vinculados ? dinero(e.cobrado) : "—", porcentajeTexto(e.participacion), dinero(e.ticket), `${e.tickets}/${e.cohorte} con cobro total`] : []),
          ...(nominal ? [dinero(e.emitido), dinero(e.comision), dinero(e.pagado), dinero(e.adelanto), dinero(e.pendiente)] : []),
        ])} />
    </SeccionMetricas>
    {operativa && <GraficoConDatos titulo="Servicios realizados por mes"
      datos={{ puntos: meses.map((m) => ({ etiqueta: m.mes, a: m.servicios })), nombreA: "Servicios realizados", estilo: "barras" }}
      tabla={<TablaMetricas titulo="Servicios realizados por mes" columnas={[{ titulo: "Mes" }, { titulo: "Servicios", numerica: true }]}
        filas={meses.map((m) => [m.mes, m.servicios])} />} />}
    {datos.cobrosMensuales.length > 0 && <GraficoConDatos titulo="Cobros atribuidos por mes"
      datos={{ puntos: datos.cobrosMensuales.map((m) => ({ etiqueta: m.mes, a: Number(m.ingreso) / 100, b: Number(m.neto) / 100 })),
        nombreA: "Cobrado", nombreB: "Neto tras reversiones", moneda: "ARS", estilo: "linea" }}
      tabla={<TablaMetricas titulo="Cobros atribuidos por mes" columnas={[{ titulo: "Mes" }, { titulo: "Cobrado", numerica: true }, { titulo: "Neto", numerica: true }]}
        filas={datos.cobrosMensuales.map((m) => [m.mes, dinero(m.ingreso), dinero(m.neto)])} />} />}
    {nominal && <GraficoConDatos titulo="Pagos y adelantos por mes"
      datos={{ puntos: meses.map((m) => ({ etiqueta: m.mes, a: Number(m.pagos) / 100, b: Number(m.adelantos) / 100 })),
        nombreA: "Pagos", nombreB: "Adelantos", moneda: "ARS", estilo: "barras" }}
      tabla={<TablaMetricas titulo="Pagos y adelantos por mes" columnas={[{ titulo: "Mes" }, { titulo: "Pagos", numerica: true }, { titulo: "Adelantos", numerica: true }]}
        filas={meses.map((m) => [m.mes, dinero(m.pagos), dinero(m.adelantos)])} />} />}
  </>;
}
