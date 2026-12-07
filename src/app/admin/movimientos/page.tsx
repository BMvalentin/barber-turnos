import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { prisma } from "@/lib/prisma";
import { anularMovimiento, registrarMovimiento } from "@/actions/movimientos/movimientos.actions";
import { consultarHistorialMovimientos, resumenPeriodosMovimientos } from "@/lib/finanzas/consultar-movimientos";
import { formatearCentavos, MONEDAS_FINANCIERAS } from "@/lib/finanzas/moneda";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import { formatearHora } from "@/lib/utils/formatear-hora";
import TotalesMovimientos from "@/components/finanzas/TotalesMovimientos";
import FormularioFinanciero from "@/components/finanzas/FormularioFinanciero";
import CatalogosMovimientos, { CAMPO_FINANCIERO } from "@/components/finanzas/CatalogosMovimientos";
import PanelCaja, { HistorialCierresCaja } from "@/components/finanzas/PanelCaja";

export default async function MovimientosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await requerirAdmin())) redirect("/admin");
  const parametros = await searchParams;
  const [historial, categorias, medios, periodos, abierta] = await Promise.all([
    consultarHistorialMovimientos(parametros), prisma.categoria_movimiento.findMany({ orderBy: [{ tipo: "asc" }, { nombre: "asc" }] }),
    prisma.medio_financiero.findMany({ orderBy: { nombre: "asc" } }), resumenPeriodosMovimientos(),
    prisma.caja.findUnique({ where: { abierta: true }, select: { id: true, abiertaEn: true, saldoInicial: true } }),
  ]);
  const { consulta } = historial;
  const urlPagina = (pagina: number) => `/admin/movimientos?${new URLSearchParams({ ...Object.fromEntries(Object.entries(consulta).filter(([, valor]) => typeof valor === "string" && valor).map(([k, v]) => [k, String(v)])), pagina: String(pagina) })}`;

  return <div className="admin-pagina">
    <header className="admin-encabezado"><div><h1>Caja</h1></div></header>
    <PanelCaja abierta={abierta} />
    {abierta && (
      <details className="admin-card p-4"><summary className="cursor-pointer font-semibold">Registrar movimiento</summary>
        <div className="mt-4"><FormularioFinanciero accion={registrarMovimiento} texto="Registrar">
          <input type="hidden" name="solicitud" value={randomUUID()} />
          <input type="hidden" name="cajaId" value={abierta.id} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label>Tipo<select className={CAMPO_FINANCIERO} name="tipo"><option value="INGRESO">Ingreso</option><option value="EGRESO">Egreso</option></select></label>
            <label>Importe<input className={CAMPO_FINANCIERO} name="importe" inputMode="decimal" required /></label>
            <label>Moneda<select className={CAMPO_FINANCIERO} name="moneda">{MONEDAS_FINANCIERAS.map((moneda) => <option key={moneda}>{moneda}</option>)}</select></label>
            <label>Categoría<select className={CAMPO_FINANCIERO} name="categoriaId" required><option value="">Elegí una categoría</option>{categorias.filter((c) => c.activa).map((c) => <option value={c.id} key={c.id}>{c.nombre} · {c.tipo.toLowerCase()}</option>)}</select></label>
            <label>Medio de pago<select className={CAMPO_FINANCIERO} name="medioId" required><option value="">Elegí un medio</option>{medios.filter((m) => m.activo).map((m) => <option value={m.id} key={m.id}>{m.nombre}</option>)}</select></label>
            <label>Descripción<input className={CAMPO_FINANCIERO} name="descripcion" maxLength={200} required /></label>
            <label>Observaciones<textarea className={CAMPO_FINANCIERO} name="observaciones" maxLength={500} /></label>
          </div>
        </FormularioFinanciero></div>
      </details>
    )}
    <HistorialCierresCaja expandirReciente={!abierta} paginaSolicitada={parametros.cierrePagina} />
    <CatalogosMovimientos categorias={categorias} medios={medios} />
    <section className="space-y-3" aria-labelledby="historial-movimientos">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold" id="historial-movimientos">{consulta.caja ? "Movimientos de la caja seleccionada" : "Historial de movimientos"}</h2>
        {consulta.caja && <Link className="admin-control" href="/admin/movimientos#historial-movimientos">Ver todo el historial</Link>}
      </div>
      <form className="admin-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {consulta.caja && <input type="hidden" name="caja" value={consulta.caja} />}
        <label>Buscar<input className={CAMPO_FINANCIERO} name="buscar" defaultValue={consulta.buscar} maxLength={100} /></label>
        <label>Desde<input className={CAMPO_FINANCIERO} type="date" name="desde" defaultValue={consulta.desde} /></label>
        <label>Hasta<input className={CAMPO_FINANCIERO} type="date" name="hasta" defaultValue={consulta.hasta} /></label>
        <label>Tipo<select className={CAMPO_FINANCIERO} name="tipo" defaultValue={consulta.tipo ?? ""}><option value="">Todos</option><option value="INGRESO">Ingreso</option><option value="EGRESO">Egreso</option></select></label>
        <label>Categoría<select className={CAMPO_FINANCIERO} name="categoria" defaultValue={consulta.categoria}><option value="">Todas</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        <label>Medio<select className={CAMPO_FINANCIERO} name="medio" defaultValue={consulta.medio}><option value="">Todos</option>{medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label>
        <label>Origen<select className={CAMPO_FINANCIERO} name="origen" defaultValue={consulta.origen ?? ""}><option value="">Todos</option><option value="MANUAL">Manual</option><option value="TURNO">Turno</option><option value="LIQUIDACION">Liquidación</option></select></label>
        <label>ID del responsable<input className={CAMPO_FINANCIERO} name="actor" defaultValue={consulta.actor} maxLength={191} /></label>
        <button type="submit" className="admin-control w-fit">Filtrar</button>
      </form>
      <div className="admin-card space-y-2 p-4"><p>{historial.cantidad} resultados</p><TotalesMovimientos totales={historial.totales} /></div>
      <ul className="admin-card divide-y divide-[var(--admin-border)]">
        {historial.movimientos.map((m) => <li className="p-4" key={m.id}><details>
          <summary className="cursor-pointer break-words"><strong>{formatearCentavos(m.centavos, m.moneda)}</strong> · {m.tipo === "INGRESO" ? "Ingreso" : "Egreso"} · {m.descripcion}{m.anuladoEn && " · Anulado"}</summary>
          <div className="mt-3 space-y-2 break-words text-sm">
            <p>{formatearFecha(m.fecha)} a las {formatearHora(m.fecha)} · {m.categoria.nombre} · {m.medio.nombre}</p>
            <p>Origen {m.origen.toLowerCase()} · Responsable {m.actorId}</p>
            {m.referencia && <p>Referencia {m.referencia}</p>}{m.observaciones && <p>{m.observaciones}</p>}
            {m.anuladoEn && <p>Anulado por {m.anuladoPor} el {formatearFecha(m.anuladoEn)} a las {formatearHora(m.anuladoEn)} · {m.motivoAnulacion}</p>}
            {!m.anuladoEn && m.origen === "MANUAL" && (!m.cajaId || m.cajaId === abierta?.id) && <FormularioFinanciero accion={anularMovimiento} texto="Anular movimiento">
              <input type="hidden" name="id" value={m.id} /><label>Motivo<input className={CAMPO_FINANCIERO} name="motivo" maxLength={500} required /></label>
            </FormularioFinanciero>}
          </div>
        </details></li>)}
      </ul>
      <nav className="flex flex-wrap gap-2" aria-label="Páginas de movimientos">
        {consulta.pagina > 1 && <Link className="admin-control" href={urlPagina(consulta.pagina - 1)}>Anterior</Link>}
        {consulta.pagina < historial.paginas && <Link className="admin-control" href={urlPagina(consulta.pagina + 1)}>Siguiente</Link>}
      </nav>
    </section>
    <details className="admin-card space-y-3 p-4">
      <summary className="cursor-pointer font-semibold">Movimientos por período</summary>
      <div className="grid gap-3 lg:grid-cols-3">
        {periodos.map(({ nombre, totales }) => <div className="min-w-0 space-y-2 p-3" key={nombre}><h2 className="font-semibold">{nombre}</h2><TotalesMovimientos totales={totales} /></div>)}
      </div>
    </details>
  </div>;
}
