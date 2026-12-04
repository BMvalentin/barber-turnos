import { anularPagoEmpleado } from "@/actions/liquidaciones/anular-pago.actions";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { moduloVisible } from "@/lib/modulos/consultas";
import { prisma } from "@/lib/prisma";
import { consultarLiquidaciones } from "@/lib/finanzas/consultar-liquidaciones";
import { saldoLiquidacion } from "@/lib/finanzas/saldo-liquidacion";
import { guardarLiquidacion } from "@/actions/liquidaciones/liquidaciones.actions";
import FormularioFinanciero from "@/components/finanzas/FormularioFinanciero";
import HistorialLiquidaciones, { dineroLiquidacion } from "@/components/finanzas/HistorialLiquidaciones";
import { CAMPO_FINANCIERO } from "@/components/finanzas/CatalogosMovimientos";

function montoCampo(centavos?: bigint) {
  return (centavos ?? BigInt(0)).toString().padStart(3, "0").replace(/(\d{2})$/, ".$1");
}

function DatosPago({ medios }: { medios: { id: string; nombre: string }[] }) {
  return <>
    <input type="hidden" name="solicitud" value={randomUUID()} />
    <div className="grid gap-2 sm:grid-cols-2">
      <label>Importe<input className={CAMPO_FINANCIERO} name="importe" inputMode="decimal" required /></label>
      <label>Medio<select className={CAMPO_FINANCIERO} name="medioId" required><option value="">Elegí un medio</option>{medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label>
      <label>Fecha y hora<input className={CAMPO_FINANCIERO} name="fecha" type="datetime-local" required /></label>
      <label>Observaciones<input className={CAMPO_FINANCIERO} name="observaciones" maxLength={500} /></label>
    </div>
  </>;
}

export default async function FichaLiquidacionesPage({ params, searchParams }: {
  params: Promise<{ empleadoId: string }>; searchParams: Promise<{ pagina?: string }>;
}) {
  if (!(await requerirAdmin())) redirect("/admin");
  const { empleadoId } = await params;
  if (!empleadoId || empleadoId.length > 191) notFound();
  const activo = await moduloVisible("LIQUIDACIONES_EMPLEADOS");
  const empleado = await prisma.barbero.findFirst({ where: { id: empleadoId, OR: [
    { usuario: { role: "EMPLEADO" } }, { liquidaciones: { some: {} } }, { pagosEmpleado: { some: {} } },
  ] }, select: { nombre: true, porcentajeGanancia: true, condicionesPago: true, usuario: { select: { role: true } } } });
  if (!empleado) notFound();
  const puedeEmitir = activo && empleado.usuario?.role === "EMPLEADO";
  const [datos, medios, adelantos] = await Promise.all([
    consultarLiquidaciones(await searchParams, empleadoId),
    prisma.medio_financiero.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
    prisma.pago_empleado.findMany({ where: { empleadoId, liquidacionId: null, aplicadoAId: null, anuladoEn: null }, orderBy: { fecha: "asc" },
      select: { id: true, importe: true, fecha: true }, take: 100 }),
  ]);
  const comisionesActivas = puedeEmitir && Boolean(await prisma.configuracion_integracion_financiera.findUnique({ where: { id: "TURNOS_LIQUIDACIONES", activa: true }, select: { id: true } }));
  const comisionesPendientes = comisionesActivas ? await prisma.comision_turno.findMany({ where: { empleadoId, liquidacionId: null, anuladaEn: null },
    select: { id: true, importe: true, fecha: true, concepto: true }, orderBy: { fecha: "desc" }, take: 20 }) : [];
  const config = empleado.condicionesPago;
  const campos = [
    { nombre: "fijo", titulo: "Importe fijo", valor: config?.fijo }, { nombre: "variable", titulo: "Variable", valor: config?.variable },
    { nombre: "bono", titulo: "Bonificación", valor: config?.bono },
  ];

  return <div className="admin-pagina">
    <header className="admin-encabezado"><div><h1>{empleado.nombre}</h1><p>Liquidaciones, pagos y adelantos.</p></div><Link className="admin-control" href="/admin/liquidaciones">Volver a Liquidaciones</Link></header>
    {puedeEmitir && <section className="grid gap-3 lg:grid-cols-2" aria-label="Operaciones de liquidación">
      <details className="admin-card p-4"><summary className="cursor-pointer font-semibold">Condiciones de pago</summary>
        <div className="mt-3"><FormularioFinanciero accion={guardarLiquidacion} texto="Guardar condiciones">
          <input type="hidden" name="operacion" value="condiciones" /><input type="hidden" name="empleadoId" value={empleadoId} />
          <div className="grid gap-2 sm:grid-cols-2">
            <label>Modalidad<select name="modalidad" className={CAMPO_FINANCIERO} defaultValue={config?.modalidad ?? "MANUAL"}>
              <option value="MANUAL">Manual</option><option value="FIJA">Fija</option><option value="MIXTA">Mixta</option></select></label>
            {campos.map(({ nombre, titulo, valor }) => <label key={nombre}>{titulo}<input className={CAMPO_FINANCIERO} name={nombre} inputMode="decimal" defaultValue={montoCampo(valor)} required /></label>)}
            <label>Comisión (%)<input className={CAMPO_FINANCIERO} name="porcentaje" type="number" min="0" max="100" step="0.01" defaultValue={empleado.porcentajeGanancia.toString()} required /></label>
          </div>
        </FormularioFinanciero></div>
      </details>
      <details className="admin-card p-4"><summary className="cursor-pointer font-semibold">Emitir liquidación</summary>
        <div className="mt-3"><FormularioFinanciero accion={guardarLiquidacion} texto="Emitir liquidación">
          <input type="hidden" name="operacion" value="emitir" /><input type="hidden" name="solicitud" value={randomUUID()} />
          <input type="hidden" name="empleadoId" value={empleadoId} />
          <div className="grid gap-2 sm:grid-cols-2">
            <label>Desde<input className={CAMPO_FINANCIERO} name="desde" type="date" required /></label>
            <label>Hasta<input className={CAMPO_FINANCIERO} name="hasta" type="date" required /></label>
            <label className="sm:col-span-2">Concepto<input className={CAMPO_FINANCIERO} name="concepto" maxLength={200} required /></label>
            {[...campos, { nombre: "comision", titulo: "Comisión manual", valor: undefined }, { nombre: "ajuste", titulo: "Ajuste", valor: undefined }].map(({ nombre, titulo, valor }) =>
              <label key={nombre}>{titulo}<input className={CAMPO_FINANCIERO} name={nombre} inputMode="decimal" defaultValue={montoCampo(valor)} required /></label>)}
            <label className="flex items-center gap-2"><input type="checkbox" name="descuento" /> Descontar el ajuste</label>
            {comisionesActivas && <label className="flex items-center gap-2"><input type="checkbox" name="incluirComisiones" /> Incorporar comisiones y ajustes verificados del período</label>}
          </div>
        </FormularioFinanciero></div>
      </details>
      <details className="admin-card p-4"><summary className="cursor-pointer font-semibold">Registrar adelanto</summary>
        <div className="mt-3"><FormularioFinanciero accion={guardarLiquidacion} texto="Registrar adelanto">
          <input type="hidden" name="operacion" value="adelantar" /><input type="hidden" name="empleadoId" value={empleadoId} />
          <DatosPago medios={medios} />
        </FormularioFinanciero></div>
      </details>
    </section>}
    {comisionesPendientes.length > 0 && <details className="admin-card p-4"><summary className="cursor-pointer font-semibold">Comisiones y ajustes sin liquidar · últimos 20</summary>
      <ul className="mt-2 space-y-1">{comisionesPendientes.map((item) => <li key={item.id}>{item.concepto} · {item.fecha.toISOString().slice(0, 10)} · {dineroLiquidacion(item.importe)}</li>)}</ul>
    </details>}
    <HistorialLiquidaciones datos={datos} ruta={`/admin/liquidaciones/${encodeURIComponent(empleadoId)}`} administrador
      accionesPago={(pago) => !pago.anuladoEn && !pago.aplicadoAId && <details>
        <summary className="cursor-pointer font-semibold">Anular registro erróneo</summary>
        <FormularioFinanciero accion={anularPagoEmpleado} texto="Anular registro">
          <input type="hidden" name="id" value={pago.id} />
          <label className="block">Motivo<input className={CAMPO_FINANCIERO} name="motivo" maxLength={500} required /></label>
        </FormularioFinanciero>
      </details>}
      acciones={(fila) => {
      const saldo = saldoLiquidacion(fila);
      if (saldo <= BigInt(0)) return null;
      const aplicables = adelantos.filter(({ importe }) => importe <= saldo);
      return <div className="space-y-3">
        <details><summary className="cursor-pointer font-semibold">Registrar pago</summary>
          <div className="mt-2"><FormularioFinanciero accion={guardarLiquidacion} texto="Registrar pago">
            <input type="hidden" name="liquidacionId" value={fila.id} /><input type="hidden" name="operacion" value="pagar" />
            <DatosPago medios={medios} />
          </FormularioFinanciero></div>
        </details>
        {aplicables.length > 0 && <details><summary className="cursor-pointer font-semibold">Aplicar adelanto</summary>
          <FormularioFinanciero accion={guardarLiquidacion} texto="Aplicar adelanto">
            <input type="hidden" name="liquidacionId" value={fila.id} /><input type="hidden" name="operacion" value="aplicar" />
            <label>Adelanto<select className={CAMPO_FINANCIERO} name="adelantoId" required>{aplicables.map((a) => <option key={a.id} value={a.id}>{dineroLiquidacion(a.importe)} · {a.fecha.toISOString().slice(0, 10)}</option>)}</select></label>
          </FormularioFinanciero>
        </details>}
        {fila.pagado === BigInt(0) && fila.aplicado === BigInt(0) && <details><summary className="cursor-pointer font-semibold">Anular liquidación</summary>
          <FormularioFinanciero accion={guardarLiquidacion} texto="Anular liquidación">
            <input type="hidden" name="liquidacionId" value={fila.id} /><input type="hidden" name="operacion" value="anular" />
            <label>Motivo<input className={CAMPO_FINANCIERO} name="motivo" maxLength={500} required /></label>
          </FormularioFinanciero>
        </details>}
      </div>;
    }} />
  </div>;
}
