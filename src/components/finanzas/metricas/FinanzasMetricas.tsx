import Link from "next/link";
import { formatearCentavos } from "@/lib/finanzas/moneda";
import { urlMetricas, type DatosMetricas } from "@/lib/metricas/dashboard";
import { dividir, porcentaje, porcentajeTexto, cero } from "@/lib/metricas/dinero";
import type { FiltrosMetricas } from "@/lib/metricas/periodos";
import { BarrasRanking, datoMonetario, GraficoConDatos, Indicadores, SeccionMetricas, TablaMetricas } from "./BloquesMetricas";

function periodoBreve(fecha: string) {
  return fecha.slice(5).split("-").reverse().join("/");
}

export default function FinanzasMetricas({ datos, filtros, analisis }: { datos: DatosMetricas; filtros: FiltrosMetricas; analisis: React.ReactNode }) {
  const fin = datos.finanzas;
  if (!fin) return null;
  const { actual, anterior, actualComparable } = fin;
  const moneda = filtros.moneda;
  const dinero = (valor: bigint | null) => datoMonetario(valor, moneda);
  const variacion = (a: bigint, b?: bigint) => {
    if (b === undefined) return undefined;
    const cambio = a - b;
    return `${cambio > cero ? "+" : ""}${dinero(cambio)} · ${porcentajeTexto(porcentaje(cambio, b))} vs. anterior`;
  };
  const solo = filtros.vista === "ingresos" ? "INGRESO" : filtros.vista === "egresos" ? "EGRESO" : undefined;
  const tipo = solo ? actual.tipos[solo] : null;
  const tiposVisibles: ("INGRESO" | "EGRESO")[] = solo ? [solo] : ["INGRESO", "EGRESO"];
  const esIngreso = solo === "INGRESO";
  const etiqueta = esIngreso ? "Ingresos" : "Egresos";
  const resumen = filtros.vista === "resumen";
  const resultados = filtros.vista === "resultados";
  const pagosCaja = fin.origen.find((x) => x.id === "LIQUIDACION" && x.tipo === "EGRESO");
  const ranking = (tipo: "INGRESO" | "EGRESO") => fin.categorias.filter((x) => x.tipo === tipo);
  const detalle = (cambio: Record<string, string | undefined>) => urlMetricas(filtros, { detalle: "caja", pagina: undefined, dia: undefined, ...cambio }) + "#detalle-metricas";
  const margenPrevio = anterior?.margen != null && actualComparable.margen != null ? (actualComparable.margen - anterior.margen).toFixed(2) + " pp vs. anterior" : undefined;
  const indicadores = solo && tipo
    ? [
      { nombre: etiqueta, valor: dinero(tipo.total), pie: variacion(actualComparable.tipos[solo].total, anterior?.tipos[solo].total) },
      { nombre: "Operaciones", valor: String(tipo.cantidad) },
      { nombre: "Promedio por operación", valor: dinero(dividir(tipo.total, tipo.cantidad)) },
      { nombre: esIngreso ? "Mayor ingreso" : "Mayor egreso", valor: tipo.cantidad ? dinero(tipo.maximo) : "—" },
      { nombre: esIngreso ? "Mejor día de ingresos" : "Día de mayor gasto", valor: tipo.mejor ? dinero(tipo.mejor.importe) : "—", pie: tipo.mejor?.fecha },
      { nombre: "Promedio diario", valor: dinero(dividir(tipo.total, actual.dias)), pie: `${actual.dias} días calendario` },
      { nombre: "Promedio por día de actividad", valor: dinero(dividir(tipo.total, tipo.activos)), pie: `${tipo.activos} días con operaciones` },
    ] : [
      { nombre: "Ingresos", valor: dinero(actual.tipos.INGRESO.total), pie: variacion(actualComparable.tipos.INGRESO.total, anterior?.tipos.INGRESO.total) },
      { nombre: "Egresos", valor: dinero(actual.tipos.EGRESO.total), pie: variacion(actualComparable.tipos.EGRESO.total, anterior?.tipos.EGRESO.total) },
      { nombre: "Resultado neto de caja", valor: dinero(actual.neto), pie: variacion(actualComparable.neto, anterior?.neto) },
      { nombre: "Margen de caja", valor: porcentajeTexto(actual.margen), pie: margenPrevio },
    ];

  const mensual = fin.mensual;
  const medida = (fila: (typeof mensual)[number]) => resultados ? fila.neto : solo ? (esIngreso ? fila.ingresos : fila.egresos) : fila.ingresos;
  const serie = fin.evolucion;
  const nombreA = resultados ? "Neto" : solo ? etiqueta : "Ingresos";
  const nombreB = !solo && !resultados ? "Egresos" : undefined;
  const tablaSerie = (filas: typeof serie, titulo: string, acumulado = false) => <TablaMetricas titulo={titulo}
    columnas={[{ titulo: "Período" }, { titulo: acumulado ? "Acumulado" : nombreA, numerica: true }, ...(nombreB && !acumulado ? [{ titulo: nombreB, numerica: true }] : [])]}
    filas={filas.map((fila) => [
      /^\d{4}-\d{2}-\d{2}$/.test(fila.fecha) && filtros.nivel === "dia"
        ? <Link key={fila.fecha} href={detalle({ dia: fila.fecha })} prefetch={false} className="underline">{fila.fecha}</Link> : fila.fecha,
      dinero(acumulado ? fila.acumulado : medida(fila)), ...(nombreB && !acumulado ? [dinero(fila.egresos)] : []),
    ])} />;

  const ajusteTotal = fin.ajustes.reduce((total, fila) => total + fila.importe, cero);
  return <>
    <Indicadores items={indicadores} />
    {!actual.operaciones && <p role="status" className="admin-card p-4 text-sm">No hay movimientos para el período y los filtros seleccionados.</p>}
    {resumen && <Indicadores items={[
      { nombre: "Operaciones", valor: String(actual.operaciones) },
      { nombre: "Ingresos diarios", valor: dinero(dividir(actual.tipos.INGRESO.total, actual.dias)) },
      { nombre: "Egresos diarios", valor: dinero(dividir(actual.tipos.EGRESO.total, actual.dias)) },
      ...(datos.atribucion ? [{ nombre: "Ticket de servicios", valor: dinero(datos.atribucion.total?.ticket ?? null), pie: `${datos.atribucion.total?.tickets ?? 0} con cobro total atribuido` }] : []),
      ...(datos.nomina ? [
        { nombre: "Pagos al equipo", valor: formatearCentavos(datos.nomina.totales.pagado, "ARS"), pie: "Registrados en Liquidaciones" },
        { nombre: "Obligaciones pendientes hoy", valor: formatearCentavos(datos.nomina.totales.pendiente, "ARS"), pie: "Saldo vigente en Liquidaciones" },
      ] : []),
    ]} />}
    {resultados && <Indicadores items={[
      { nombre: "Egresos / ingresos", valor: porcentajeTexto(actual.relacion) },
      { nombre: "Días con resultado positivo", valor: String(actual.positivos) },
      { nombre: "Días con resultado negativo", valor: String(actual.negativos) },
    ]} />}
    <GraficoConDatos titulo={resultados ? "Resultado por período" : solo ? `${etiqueta} en el tiempo` : "Ingresos y egresos en el tiempo"}
      descripcion={filtros.nivel === "dia" && actual.operaciones ? "Seleccioná un día en el gráfico o en la tabla para consultar sus movimientos." : undefined}
      datos={{ puntos: actual.operaciones ? serie.map((p) => ({ etiqueta: periodoBreve(p.fecha), a: Number(medida(p)) / 100, b: Number(p.egresos) / 100, href: filtros.nivel === "dia" ? detalle({ dia: p.fecha }) : undefined })) : [],
        nombreA, nombreB, moneda, estilo: resultados ? "barras" : "linea" }} tabla={tablaSerie(serie, "Evolución del período")} />
    {analisis}
    {(resultados || resumen) && <GraficoConDatos titulo="Resultado acumulado"
      descripcion="Suma progresiva de los resultados desde el inicio del período."
      datos={{ puntos: actual.operaciones ? serie.map((p) => ({ etiqueta: periodoBreve(p.fecha), a: Number(p.acumulado) / 100 })) : [], nombreA: "Acumulado", moneda, estilo: "area" }}
      tabla={tablaSerie(serie, "Resultado acumulado", true)} />}
    <GraficoConDatos titulo="Comparación mensual"
      descripcion={`Serie de ${filtros.historial} meses hasta el último día del período seleccionado.`}
      datos={{ puntos: mensual.some((p) => p.ingresos !== cero || p.egresos !== cero) ? mensual.map((p) => ({ etiqueta: p.fecha, a: Number(medida(p)) / 100, b: Number(p.egresos) / 100 })) : [],
        nombreA, nombreB, moneda, estilo: "barras" }} tabla={tablaSerie(mensual, "Comparación mensual")} />
    {!resultados && <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      {tiposVisibles.map((t) => <BarrasRanking key={t} titulo={t === "INGRESO" ? "Categorías de ingresos" : "Categorías de egresos"}
        moneda={moneda} filas={ranking(t)} total={actual.tipos[t].total} href={(id) => detalle({ categoria: id, tipo: t })} />)}
      {solo && <>
        <BarrasRanking titulo="Medios de pago" moneda={moneda} filas={fin.medios.filter((x) => x.tipo === solo)} total={tipo?.total}
          href={(id) => detalle({ medio: id })} />
        <BarrasRanking titulo="Origen de los registros" moneda={moneda} filas={fin.origen.filter((x) => x.tipo === solo)} total={tipo?.total}
          href={(id) => detalle({ origen: id })} />
      </>}
    </div>}
    {solo === "EGRESO" && <>
      <Indicadores items={[
        { nombre: "Pagos y adelantos del equipo en Caja", valor: dinero(pagosCaja?.importe ?? cero) },
        { nombre: "Devoluciones y ajustes identificados", valor: dinero(ajusteTotal) },
      ]} />
      <SeccionMetricas titulo="Devoluciones, contracargos y correcciones">
        <TablaMetricas titulo="Ajustes verificados" columnas={[{ titulo: "Clase" }, { titulo: "Operaciones", numerica: true }, { titulo: "Importe", numerica: true }]}
          filas={fin.ajustes.map((x) => [x.nombre, x.operaciones, dinero(x.importe)])} />
      </SeccionMetricas>
      {anterior && <SeccionMetricas titulo="Egresos por categoría frente al período anterior">
        <TablaMetricas titulo="Egresos por categoría" columnas={[{ titulo: "Categoría" }, { titulo: "Comparable", numerica: true }, { titulo: "Anterior", numerica: true }]}
          filas={compararCategorias(fin.categoriasComparables, fin.categoriasPrevias).map((x) => [x.nombre, dinero(x.actual), dinero(x.anterior)])} />
      </SeccionMetricas>}
    </>}
    {(resumen || resultados) && fin.proyeccion && <SeccionMetricas titulo="Estimación de cierre mensual"
      descripcion={`Importe registrado en ${actual.dias} días calendario, dividido por esos días y multiplicado por los días del mes.`}>
      <Indicadores items={[
        { nombre: "Ingresos estimados", valor: dinero(fin.proyeccion.ingresos) },
        { nombre: "Egresos estimados", valor: dinero(fin.proyeccion.egresos) },
        { nombre: "Resultado estimado", valor: formatearCentavos(fin.proyeccion.neto, moneda) },
      ]} />
    </SeccionMetricas>}
  </>;
}

function compararCategorias(actuales: NonNullable<DatosMetricas["finanzas"]>["categorias"], anteriores: typeof actuales) {
  const porId = new Map<string, { nombre: string; actual: bigint; anterior: bigint }>();
  for (const x of actuales) if (x.tipo === "EGRESO") porId.set(x.id, { nombre: x.nombre, actual: x.importe, anterior: cero });
  for (const x of anteriores) if (x.tipo === "EGRESO") {
    const fila = porId.get(x.id) ?? { nombre: x.nombre, actual: cero, anterior: cero };
    fila.anterior = x.importe;
    porId.set(x.id, fila);
  }
  return [...porId.values()];
}
