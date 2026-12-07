import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { obtenerMetricas, opcionesMetricas, urlMetricas, type DatosMetricas } from "@/lib/metricas/dashboard";
import { generarHallazgos } from "@/lib/metricas/hallazgos";
import { leerFiltrosMetricas, type FiltrosMetricas } from "@/lib/metricas/periodos";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import { formatearHora } from "@/lib/utils/formatear-hora";
import Filtros from "@/components/finanzas/metricas/FiltrosMetricas";
import FinanzasMetricas from "@/components/finanzas/metricas/FinanzasMetricas";
import AgendaMetricas from "@/components/finanzas/metricas/AgendaMetricas";
import EquipoMetricas from "@/components/finanzas/metricas/EquipoMetricas";
import { datoMonetario, SeccionMetricas, TablaMetricas } from "@/components/finanzas/metricas/BloquesMetricas";

export const metadata = { title: "Métricas", robots: { index: false } };

function IndicadoresCargando() {
  return <div className="space-y-4" role="status" aria-label="Cargando métricas">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[1, 2, 3, 4].map((n) => <div className="admin-card h-24 animate-pulse motion-reduce:animate-none" key={n} />)}
    </div>
    <div className="admin-card h-64 animate-pulse motion-reduce:animate-none" />
  </div>;
}

function Detalle({ datos, filtros }: { datos: DatosMetricas; filtros: FiltrosMetricas }) {
  const detalle = datos.detalle;
  if (!detalle) return null;
  return <div id="detalle-metricas" className="scroll-mt-20">
    <SeccionMetricas titulo={filtros.detalle === "agenda" ? "Turnos del período" : filtros.detalle === "pagos" ? "Pagos y adelantos" : "Movimientos del período"}>
      <TablaMetricas titulo="Detalle del período" columnas={[{ titulo: "Fecha" }, { titulo: "Concepto" }, { titulo: "Tipo" }, { titulo: "Medio" }, { titulo: "Importe", numerica: true }]}
        filas={detalle.filas.map((f) => [`${formatearFecha(f.fecha)} · ${formatearHora(f.fecha)}`, f.nombre, f.clase.toLowerCase(), f.medio ?? "—", datoMonetario(f.importe, detalle.moneda)])} />
      <nav className="flex flex-wrap gap-2" aria-label="Detalle paginado">
        {filtros.pagina > 1 && <Link className="admin-control" prefetch={false} href={urlMetricas(filtros, { pagina: String(filtros.pagina - 1) }) + "#detalle-metricas"}>Anterior</Link>}
        {detalle.siguiente && <Link className="admin-control" prefetch={false} href={urlMetricas(filtros, { pagina: String(filtros.pagina + 1) }) + "#detalle-metricas"}>Siguiente</Link>}
        <Link className="admin-control" prefetch={false} href={urlMetricas(filtros, { detalle: undefined, dia: undefined, pagina: undefined })}>Cerrar detalle</Link>
      </nav>
    </SeccionMetricas>
  </div>;
}

async function ContenidoMetricas({ filtros, opcionesPendientes, datosPendientes }: {
  filtros: FiltrosMetricas;
  opcionesPendientes: ReturnType<typeof opcionesMetricas>; datosPendientes: ReturnType<typeof obtenerMetricas>;
}) {
  const [datos, opciones] = await Promise.all([datosPendientes, opcionesPendientes]);
  const hallazgos = generarHallazgos(datos, filtros, opciones);
  const tipoDetalle = filtros.vista === "servicios" ? "agenda" : filtros.vista === "empleados" ? "pagos" : "caja";
  const analisis = hallazgos.length > 0 && <SeccionMetricas titulo="Análisis del negocio">
      <ul className="space-y-1.5 text-sm">{hallazgos.map((texto) => <li className="border-l-2 border-[var(--page-primary)] pl-3" key={texto}>{texto}</li>)}</ul>
    </SeccionMetricas>;
  return <>
    {filtros.vista === "servicios" ? <AgendaMetricas datos={datos} filtros={filtros} opciones={opciones} />
      : filtros.vista === "empleados" ? <EquipoMetricas datos={datos} filtros={filtros} opciones={opciones} />
      : <FinanzasMetricas datos={datos} filtros={filtros} analisis={analisis} />}
    {(filtros.vista === "servicios" || filtros.vista === "empleados") && analisis}
    {(filtros.vista === "servicios" || filtros.vista === "empleados") && <p className="text-sm text-[var(--admin-texto-secundario)]">Los filtros de Caja se aplican a los cobros atribuidos. Turnos, liquidaciones y pagos usan el período y sus propios filtros de servicio o profesional cuando correspondan.</p>}
    {!datos.detalle && <Link className="admin-control w-fit" prefetch={false} href={urlMetricas(filtros, { detalle: tipoDetalle, dia: undefined, pagina: undefined }) + "#detalle-metricas"}>Ver detalle del período</Link>}
    <Detalle datos={datos} filtros={filtros} />
  </>;
}

export default async function MetricasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await requerirAdmin())) redirect("/admin");
  const filtros = leerFiltrosMetricas(await searchParams);
  const opcionesPendientes = opcionesMetricas();
  const datosPendientes = obtenerMetricas(filtros);
  return <div className="admin-pagina min-w-0">
    <header className="admin-encabezado"><div><h1>Métricas</h1><p>Finanzas y actividad de la barbería</p></div></header>
    <Filtros filtros={filtros} opciones={await opcionesPendientes} />
    <Suspense fallback={<IndicadoresCargando />} key={urlMetricas(filtros)}>
      <ContenidoMetricas filtros={filtros} opcionesPendientes={opcionesPendientes} datosPendientes={datosPendientes} />
    </Suspense>
  </div>;
}
