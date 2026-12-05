import Link from "next/link";
import type { ReactNode } from "react";
import { urlMetricas, type OpcionesMetricas } from "@/lib/metricas/dashboard";
import { moverMes, PESTANAS, PERIODOS, type FiltrosMetricas as Filtros, type VistaMetricas } from "@/lib/metricas/periodos";

const campo = "min-h-10 w-full min-w-0 rounded-lg border border-[var(--admin-border-fuerte)] bg-[var(--admin-item)] px-2.5 text-sm";
const independientes = new Set<VistaMetricas>(["resumen", "ingresos", "egresos", "resultados"]);
const limpiarDetalle = { detalle: undefined, dia: undefined, pagina: undefined };

function Selector({ nombre, etiqueta, valor, opciones }: { nombre: string; etiqueta: string; valor?: string; opciones: ReactNode }) {
  return <label className="min-w-0 space-y-1 text-sm font-medium">
    <span>{etiqueta}</span><select className={campo} name={nombre} defaultValue={valor ?? ""}>{opciones}</select>
  </label>;
}

function ListaOpciones({ items, todos = "Todos" }: { items: { id: string; nombre: string }[]; todos?: string }) {
  return <><option value="">{todos}</option>{items.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</>;
}

export default function FiltrosMetricas({ filtros, opciones }: {
  filtros: Filtros; opciones: OpcionesMetricas;
}) {
  const mes = filtros.mes ?? filtros.rango.hasta.slice(0, 7);
  const ayer = moverMes(mes, -1).slice(0, 7);
  const siguiente = moverMes(mes, 1).slice(0, 7);
  const mesActual = filtros.hoy.slice(0, 7);
  const cambiarMes = (mes: string) => urlMetricas(filtros, { mes, periodo: "mes-especifico", desde: undefined, hasta: undefined, ...limpiarDetalle });
  const financiero = independientes.has(filtros.vista);
  const tipoFijo = filtros.vista === "ingresos" || filtros.vista === "egresos";
  const exportar = (formato: string) => urlMetricas(filtros, { formato, ...limpiarDetalle }, "/admin/metricas/exportar");
  const vigentes = [
    filtros.categoria ? opciones.categorias.find((c) => c.id === filtros.categoria)?.nombre ?? "Categoría filtrada" : undefined,
    filtros.medio ? opciones.medios.find((m) => m.id === filtros.medio)?.nombre ?? "Medio filtrado" : undefined,
    filtros.empleado ? opciones.empleados.find((e) => e.id === filtros.empleado)?.nombre ?? "Empleado filtrado" : undefined,
    filtros.servicio ? opciones.servicios.find((e) => e.id === filtros.servicio)?.nombre ?? "Servicio filtrado" : undefined,
    filtros.origen ? { MANUAL: "Carga directa", AUTOMATICO: "Integraciones", TURNO: "Turnos", LIQUIDACION: "Liquidaciones" }[filtros.origen] : undefined,
  ].filter(Boolean);

  return <>
    <nav aria-label="Apartados de Métricas" className="flex max-w-full gap-1 overflow-x-auto border-b border-[var(--admin-border)] pb-2">
      {Object.entries(PESTANAS).map(([id, nombre]) => <Link key={id} prefetch={false} aria-current={filtros.vista === id ? "page" : undefined}
        className="admin-control shrink-0 aria-[current=page]:bg-[var(--page-primary-soft)] aria-[current=page]:font-semibold"
        href={urlMetricas(filtros, { vista: id, tipo: tipoFijo ? undefined : filtros.tipo, ...limpiarDetalle })}>{nombre}</Link>)}
    </nav>
    <section className="admin-card space-y-3 p-3.5 sm:p-4" aria-label="Período y filtros">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold tabular-nums">{filtros.rango.desde} al {filtros.rango.hasta}</p>
          {filtros.previo && <p className="text-xs text-[var(--admin-texto-secundario)]">
            Comparación {filtros.previo.desde} al {filtros.previo.hasta}
            {filtros.comparable.hasta !== filtros.rango.hasta && ` · tramo actual hasta ${filtros.comparable.hasta}`}
          </p>}
          {vigentes.length > 0 && <p className="text-xs text-[var(--admin-texto-secundario)]">{vigentes.join(" · ")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link prefetch={false} className="admin-control" href={cambiarMes(ayer)}>Mes anterior</Link>
          {siguiente <= mesActual && <Link prefetch={false} className="admin-control" href={cambiarMes(siguiente)}>Mes siguiente</Link>}
          <a className="admin-control" href={exportar("csv")}>CSV</a>
          <a className="admin-control" href={exportar("excel")}>Excel</a>
        </div>
      </div>
      <form key={urlMetricas(filtros)} action="/admin/metricas" method="get" className="space-y-3">
        <input type="hidden" name="vista" value={filtros.vista} />
        <div className="grid items-end gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Selector nombre="periodo" etiqueta="Período" valor={filtros.periodo}
            opciones={Object.entries(PERIODOS).map(([id, etiqueta]) => <option key={id} value={id}>{etiqueta}</option>)} />
          <Selector nombre="moneda" etiqueta="Moneda de Caja" valor={filtros.moneda}
            opciones={["ARS", "USD", "EUR"].map((m) => <option key={m}>{m}</option>)} />
          <Selector nombre="comparar" etiqueta="Comparación" valor={filtros.comparar}
            opciones={<><option value="si">Período anterior</option><option value="no">Sin comparación</option></>} />
          <button className="admin-accion" type="submit">Aplicar filtros</button>
        </div>
        {filtros.errorRango && <p role="alert" className="text-sm">{filtros.periodo === "mes-especifico" ? "Elegí un mes válido hasta el mes actual." : "Elegí un rango válido de hasta 366 días y con fin hasta hoy."} Se muestra el mes actual.</p>}
        <details open={filtros.periodo === "personalizado" || filtros.periodo === "mes-especifico"} className="space-y-2.5">
          <summary className="w-fit cursor-pointer text-sm font-medium underline underline-offset-2">Mes, rango personalizado y más filtros</summary>
          <div className="grid items-end gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="min-w-0 space-y-1 text-sm font-medium"><span>Mes y año</span><input className={campo} type="month" name="mes" max={mesActual} defaultValue={filtros.mes} /></label>
            <label className="min-w-0 space-y-1 text-sm font-medium"><span>Desde (rango personalizado)</span><input className={campo} type="date" name="desde" defaultValue={filtros.desde} max={filtros.hoy} /></label>
            <label className="min-w-0 space-y-1 text-sm font-medium"><span>Hasta (rango personalizado)</span><input className={campo} type="date" name="hasta" defaultValue={filtros.hasta} max={filtros.hoy} /></label>
            <Selector nombre="historial" etiqueta="Historial mensual" valor={filtros.historial} opciones={<><option value="6">6 meses</option><option value="12">12 meses</option></>} />
            {financiero && <Selector nombre="nivel" etiqueta="Agrupar por" valor={filtros.nivel}
              opciones={<><option value="dia">Día</option><option value="semana">Semana</option><option value="mes">Mes</option></>} />}
            <Selector nombre="categoria" etiqueta="Categoría de Caja" valor={filtros.categoria} opciones={<ListaOpciones items={opciones.categorias} todos="Todas" />} />
            <Selector nombre="medio" etiqueta="Medio de Caja" valor={filtros.medio} opciones={<ListaOpciones items={opciones.medios} />} />
            <Selector nombre="origen" etiqueta="Origen en Caja" valor={filtros.origen} opciones={<>
              <option value="">Todos</option><option value="MANUAL">Carga directa</option><option value="AUTOMATICO">Integraciones</option>
              <option value="TURNO">Turnos</option><option value="LIQUIDACION">Liquidaciones</option>
            </>} />
            {!tipoFijo && <Selector nombre="tipo" etiqueta="Tipo en Caja" valor={filtros.tipo}
              opciones={<><option value="">Todos</option><option value="INGRESO">Ingreso</option><option value="EGRESO">Egreso</option></>} />}
            <Selector nombre="empleado" etiqueta="Profesional" valor={filtros.empleado} opciones={<ListaOpciones items={opciones.empleados} />} />
            <Selector nombre="servicio" etiqueta="Servicio" valor={filtros.servicio} opciones={<ListaOpciones items={opciones.servicios} />} />
          </div>
          <Link prefetch={false} href={`/admin/metricas?vista=${filtros.vista}`} className="text-sm underline">Restablecer filtros</Link>
        </details>
      </form>
    </section>
  </>;
}
