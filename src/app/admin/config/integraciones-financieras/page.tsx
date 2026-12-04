import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { moduloVisible } from "@/lib/modulos/consultas";
import { INTEGRACIONES_FINANCIERAS } from "@/lib/finanzas/integraciones";
import { formatearCentavos } from "@/lib/finanzas/moneda";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import { conciliarEventosFinancieros, guardarIntegracion } from "@/actions/movimientos/integraciones.actions";
import FormularioFinanciero from "@/components/finanzas/FormularioFinanciero";

export default async function IntegracionesFinancierasPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  if (!(await requerirAdmin())) redirect("/admin");
  const [movimientos, liquidaciones] = await Promise.all([moduloVisible("MOVIMIENTOS"), moduloVisible("LIQUIDACIONES_EMPLEADOS")]);
  if (!movimientos && !liquidaciones) redirect("/admin/config");
  const pagina = z.coerce.number().int().min(1).max(10000).catch(1).parse((await searchParams).pagina);
  const [configuraciones, eventos] = await Promise.all([
    prisma.configuracion_integracion_financiera.findMany(),
    movimientos ? prisma.evento_financiero.findMany({ orderBy: [{ fecha: "desc" }, { id: "desc" }], take: 31, skip: (pagina - 1) * 30 }) : [],
  ]);
  return <div className="admin-pagina">
    <header className="admin-encabezado"><div><h1>Integraciones financieras</h1><p>Activá la contabilización automática de operaciones nuevas. Incorporá por separado las operaciones anteriores verificadas.</p></div></header>
    <section className="grid gap-3 lg:grid-cols-3" aria-label="Integraciones">
      {Object.entries(INTEGRACIONES_FINANCIERAS).filter(([id]) => id === "TURNOS_LIQUIDACIONES" ? liquidaciones : movimientos).map(([id, etiqueta]) => {
        const activa = configuraciones.some((config) => config.id === id && config.activa);
        return <div className="admin-card space-y-2 p-4" key={id}>
          <h2 className="font-semibold">{etiqueta}</h2><p>{activa ? "Activa" : "Inactiva"}</p>
          <FormularioFinanciero accion={guardarIntegracion} texto={activa ? "Desactivar" : "Activar"}>
            <input type="hidden" name="id" value={id} /><input type="hidden" name="estado" value={activa ? "desactivar" : "activar"} />
          </FormularioFinanciero>
        </div>;
      })}
    </section>
    {movimientos && <section className="admin-card space-y-3 p-4" aria-labelledby="conciliacion-financiera">
      <h2 className="text-lg font-semibold" id="conciliacion-financiera">Conciliación de operaciones verificadas</h2>
      {!eventos.length ? <p>No hay operaciones en esta página.</p> : <FormularioFinanciero accion={conciliarEventosFinancieros} texto="Confirmar incorporación">
        <ul className="divide-y divide-[var(--admin-border)]">{eventos.slice(0, 30).map((evento) => <li key={evento.id} className="py-2">
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" name="evento" value={evento.id} disabled={Boolean(evento.movimientoId || evento.anuladoEn)} />
            <span className="min-w-0 break-words"><strong>{formatearCentavos(evento.importe, "ARS")}</strong> · {evento.descripcion} · {formatearFecha(evento.fecha)} · {evento.anuladoEn ? "Anulada" : evento.movimientoId ? "Incorporada" : "Pendiente"}
              {evento.comisionProveedor !== null && ` · Comisión informada por Mercado Pago: ${formatearCentavos(evento.comisionProveedor, "ARS")}`}
              {evento.incorporadoPor && ` por ${evento.incorporadoPor}`}</span></label>
        </li>)}</ul>
      </FormularioFinanciero>}
      <nav aria-label="Páginas de conciliación" className="flex flex-wrap gap-2">
        {pagina > 1 && <Link className="admin-control" href={`?pagina=${pagina - 1}`}>Anterior</Link>}
        {eventos.length > 30 && <Link className="admin-control" href={`?pagina=${pagina + 1}`}>Siguiente</Link>}
      </nav>
    </section>}
  </div>;
}
