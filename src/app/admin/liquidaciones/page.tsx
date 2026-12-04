import Link from "next/link";
import { redirect } from "next/navigation";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { moduloVisible } from "@/lib/modulos/consultas";
import { prisma } from "@/lib/prisma";
import { consultarLiquidaciones } from "@/lib/finanzas/consultar-liquidaciones";
import HistorialLiquidaciones from "@/components/finanzas/HistorialLiquidaciones";
import CatalogosMovimientos, { CAMPO_FINANCIERO } from "@/components/finanzas/CatalogosMovimientos";

export default async function LiquidacionesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await requerirAdmin())) redirect("/admin");
  const activo = await moduloVisible("LIQUIDACIONES_EMPLEADOS");
  const [datos, empleados, medios] = await Promise.all([consultarLiquidaciones(await searchParams), prisma.barbero.findMany({
    where: activo ? { OR: [{ usuario: { role: "EMPLEADO" } }, { liquidaciones: { some: {} } }, { pagosEmpleado: { some: {} } }] }
      : { OR: [{ liquidaciones: { some: {} } }, { pagosEmpleado: { some: {} } }] },
    select: { id: true, nombre: true }, orderBy: [{ nombre: "asc" }, { id: "asc" }],
  }), activo ? prisma.medio_financiero.findMany({ orderBy: { nombre: "asc" } }) : []]);
  const filtros = datos.filtros;
  return <div className="admin-pagina">
    <header className="admin-encabezado"><div><h1>Liquidaciones</h1><p>Obligaciones, pagos y adelantos en pesos argentinos.</p></div></header>
    <section className="admin-card space-y-2 p-4" aria-label="Fichas de empleados">
      <h2 className="font-semibold">Empleados</h2>
      <ul className="flex flex-wrap gap-2">{empleados.map((e) => <li key={e.id}><Link className="admin-control" href={`/admin/liquidaciones/${e.id}`}>{e.nombre}</Link></li>)}</ul>
      {!empleados.length && <p>No hay fichas de empleados disponibles.</p>}
    </section>
    <form className="admin-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label>Empleado<select className={CAMPO_FINANCIERO} name="empleado" defaultValue={filtros.empleado}><option value="">Todos</option>{empleados.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
      <label>Desde<input className={CAMPO_FINANCIERO} type="date" name="desde" defaultValue={filtros.desde} /></label>
      <label>Hasta<input className={CAMPO_FINANCIERO} type="date" name="hasta" defaultValue={filtros.hasta} /></label>
      <label>Estado<select className={CAMPO_FINANCIERO} name="estado" defaultValue={filtros.estado ?? ""}><option value="">Todos</option>{["PENDIENTE", "PARCIAL", "PAGADA", "ANULADA"].map((valor) => <option key={valor} value={valor}>{valor.toLowerCase()}</option>)}</select></label>
      <button type="submit" className="admin-control w-fit">Filtrar</button>
    </form>
    {activo && <CatalogosMovimientos medios={medios} />}
    <HistorialLiquidaciones datos={datos} ruta="/admin/liquidaciones" administrador />
  </div>;
}
