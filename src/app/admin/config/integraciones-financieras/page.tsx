import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { INTEGRACIONES_FINANCIERAS } from "@/lib/finanzas/integraciones";
import { formatearCentavos } from "@/lib/finanzas/moneda";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import { conciliarEventosFinancieros, guardarIntegracion } from "@/actions/movimientos/integraciones.actions";
import FormularioFinanciero from "@/components/finanzas/FormularioFinanciero";
import { CAMPO_FINANCIERO } from "@/components/finanzas/CatalogosMovimientos";

export default async function IntegracionesFinancierasPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  if (!(await requerirAdmin())) redirect("/admin");
  const pagina = z.coerce.number().int().min(1).max(10000).catch(1).parse((await searchParams).pagina);
  const [configuraciones, eventos, caja, medios] = await Promise.all([
    prisma.configuracion_integracion_financiera.findMany(),
    prisma.evento_financiero.findMany({ orderBy: [{ fecha: "desc" }, { id: "desc" }], take: 31, skip: (pagina - 1) * 30 }),
    prisma.caja.findUnique({ where: { abierta: true }, select: { id: true } }),
    prisma.medio_financiero.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);
  const listado = <ul className="divide-y divide-[var(--admin-border)]">{eventos.slice(0, 30).map((evento) => {
    const pendiente = !evento.movimientoId && !evento.anuladoEn;
    return <li key={evento.id} className="space-y-2 py-2">
      <label className="flex items-start gap-2 text-sm">
        {caja && <input type="checkbox" className="mt-1" name="evento" value={evento.id} disabled={!pendiente} />}
        <span className="min-w-0 break-words"><strong>{formatearCentavos(evento.importe, "ARS")}</strong> · {evento.descripcion} · {formatearFecha(evento.fecha)} · {evento.anuladoEn ? "Anulada" : evento.movimientoId ? "Incorporada" : "Pendiente"}
          {evento.comisionProveedor !== null && ` · Comisión informada por Mercado Pago: ${formatearCentavos(evento.comisionProveedor, "ARS")}`}
          {evento.incorporadoPor && ` por ${evento.incorporadoPor}`}</span>
      </label>
      {caja && pendiente && evento.integracion === "COBROS_MOVIMIENTOS" && evento.medioId === "otro" &&
        <label className="block max-w-xs text-sm">Medio del cobro
          <select className={CAMPO_FINANCIERO} name={`medio:${evento.id}`}>
            <option value="">Confirmá cómo se cobró</option>
            {medios.map((medio) => <option key={medio.id} value={medio.id}>{medio.nombre}</option>)}
          </select>
        </label>}
    </li>;
  })}</ul>;
  return <div className="admin-pagina">
    <header className="admin-encabezado"><div><h1>Integraciones financieras</h1><p>Activá la contabilización automática de operaciones nuevas. Incorporá por separado las operaciones anteriores verificadas.</p></div></header>
    <section className="grid gap-3 lg:grid-cols-3" aria-label="Integraciones">
      {Object.entries(INTEGRACIONES_FINANCIERAS).map(([id, etiqueta]) => {
        const activa = configuraciones.some((config) => config.id === id && config.activa);
        return <div className="admin-card space-y-2 p-4" key={id}>
          <h2 className="font-semibold">{etiqueta}</h2><p>{activa ? "Activa" : "Inactiva"}</p>
          <FormularioFinanciero accion={guardarIntegracion} texto={activa ? "Desactivar" : "Activar"}>
            <input type="hidden" name="id" value={id} /><input type="hidden" name="estado" value={activa ? "desactivar" : "activar"} />
          </FormularioFinanciero>
        </div>;
      })}
    </section>
    <section className="admin-card space-y-3 p-4" aria-labelledby="conciliacion-financiera">
      <h2 className="text-lg font-semibold" id="conciliacion-financiera">Conciliación de operaciones verificadas</h2>
      {!caja && <p>Para incorporar operaciones, abrí una caja. <Link className="underline" href="/admin/movimientos">Ir a Caja</Link></p>}
      {!eventos.length ? <p>No hay operaciones en esta página.</p> : caja
        ? <FormularioFinanciero accion={conciliarEventosFinancieros} texto="Incorporar a la caja abierta">
            <input type="hidden" name="cajaId" value={caja.id} />
            {listado}
          </FormularioFinanciero>
        : listado}
      <nav aria-label="Páginas de conciliación" className="flex flex-wrap gap-2">
        {pagina > 1 && <Link className="admin-control" href={`?pagina=${pagina - 1}`}>Anterior</Link>}
        {eventos.length > 30 && <Link className="admin-control" href={`?pagina=${pagina + 1}`}>Siguiente</Link>}
      </nav>
    </section>
  </div>;
}
