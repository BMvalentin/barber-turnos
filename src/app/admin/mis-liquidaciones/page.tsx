import { redirect } from "next/navigation";
import { requerirPanel } from "@/lib/seguridad/requerir-admin";
import { consultarLiquidaciones } from "@/lib/finanzas/consultar-liquidaciones";
import HistorialLiquidaciones from "@/components/finanzas/HistorialLiquidaciones";

export default async function MisLiquidacionesPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const contexto = await requerirPanel();
  if (contexto?.rol !== "EMPLEADO" || !contexto.barberoId) redirect("/admin");
  const { pagina } = await searchParams;
  const datos = await consultarLiquidaciones({ pagina }, contexto.barberoId);
  return <div className="admin-pagina">
    <header className="admin-encabezado"><div><h1>Mis liquidaciones y pagos</h1></div></header>
    <HistorialLiquidaciones datos={datos} ruta="/admin/mis-liquidaciones" />
  </div>;
}
