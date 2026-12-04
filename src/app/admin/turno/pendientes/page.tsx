import type { Prisma } from "../../../../../generated/prisma/client";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { moduloVisible } from "@/lib/modulos/consultas";
import { completedTurno } from "@/actions/turnos/completar.actions";
import { confirmarTurno } from "@/actions/turnos/confirmar.actions";
import { cancelTurno } from "@/actions/sesion/cancelar-turno.actions";
import { actualizarEstadoPagoTurno } from "@/actions/turnos/estado.actions";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import { formatearHora } from "@/lib/utils/formatear-hora";

async function resolverTurno(formulario: FormData) {
  "use server";
  if (!(await requerirAdmin())) redirect("/admin");
  const id = formulario.get("id");
  const estado = formulario.get("estado");
  const operacion = formulario.get("operacion");
  if (typeof id !== "string" || !id) redirect("/admin/turno/pendientes?resultado=error");

  let guardado = false;
  if (operacion === "cancelar") guardado = Boolean((await cancelTurno(id)).success);
  if (operacion === "completar") guardado = Boolean((await completedTurno({}, formulario)).success);
  if (operacion === "confirmar") {
    const turno = await prisma.turno.findUnique({ where: { id }, select: { estadoPago: true, metodoPago: true } });
    if (turno?.estadoPago === "EN_ACREDITACION" && turno.metodoPago === "TRANSFERENCIA") {
      guardado = Boolean((await confirmarTurno(id)).success);
    }
  }
  if (operacion === "cobrar" && (estado === "PENDIENTE" || estado === "SEÑADO")) {
    guardado = Boolean((await actualizarEstadoPagoTurno(id, "PAGADO", estado)).success);
  }
  redirect(`/admin/turno/pendientes?resultado=${guardado ? "guardado" : "error"}`);
}

export default async function TurnosPendientesPage({ searchParams }: {
  searchParams: Promise<{ resultado?: string | string[]; despues?: string | string[] }>;
}) {
  if (!(await requerirAdmin())) redirect("/admin");
  const agenda = await moduloVisible("AGENDA_INTERNA");
  const { resultado, despues } = await searchParams;
  const cursor = typeof despues === "string" && despues.length <= 191 ? despues : undefined;
  const acreditadosCancelados = {
    estado: "CANCELADO", metodoPago: "MERCADO_PAGO", estadoPago: { in: ["SEÑADO", "PAGADO", "APROBADO"] },
  } satisfies Prisma.turnoWhereInput;
  const turnos = await prisma.turno.findMany({
    where: agenda ? acreditadosCancelados : { OR: [acreditadosCancelados, { estado: { in: ["PENDIENTE", "CONFIRMADO"] } }] },
    orderBy: [{ horarioReservado: "asc" }, { id: "asc" }],
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    take: 26,
    select: { id: true, horarioReservado: true, estado: true, estadoPago: true, metodoPago: true, servicio: { select: { nombre: true } } },
  });

  return (
    <section className="admin-pagina">
      <header className="admin-encabezado"><div><h1>Turnos por resolver</h1><p>{agenda ? "Revisá los cobros acreditados en turnos cancelados." : "Gestioná los compromisos existentes mientras la Agenda está deshabilitada."}</p></div></header>
      {resultado === "guardado" && <p role="status">El turno se actualizó.</p>}
      {resultado === "error" && <p role="alert">No se pudo aplicar el cambio. Revisá el estado actual del turno.</p>}
      {!turnos.length && <p>No hay turnos por resolver en esta página.</p>}
      <ul className="space-y-2">
        {turnos.slice(0, 25).map((turno) => (
          <li key={turno.id} className="admin-card grid gap-3 p-4 sm:grid-cols-[1fr_auto]">
            <div><h2>{turno.servicio.nombre}</h2><p className="text-sm">{formatearFecha(turno.horarioReservado)} a las {formatearHora(turno.horarioReservado)} · {turno.estado} · {turno.estadoPago}</p></div>
            <form action={resolverTurno} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={turno.id} />
              <input type="hidden" name="estado" value={turno.estadoPago} />
              {turno.estado === "CONFIRMADO" && <button className="admin-control" name="operacion" value="completar">Completar</button>}
              {turno.estado === "PENDIENTE" && turno.metodoPago === "TRANSFERENCIA" && turno.estadoPago === "EN_ACREDITACION" && <button className="admin-control" name="operacion" value="confirmar">Confirmar transferencia</button>}
              {turno.estado === "CONFIRMADO" && (turno.estadoPago === "PENDIENTE" || turno.estadoPago === "SEÑADO") && <button className="admin-control" name="operacion" value="cobrar">Registrar cobro</button>}
              {turno.estado === "CANCELADO"
                ? <p>Resolvé la acreditación en Mercado Pago.</p>
                : <button className="admin-control" name="operacion" value="cancelar">Cancelar</button>}
            </form>
          </li>
        ))}
      </ul>
      <nav className="flex flex-wrap gap-2" aria-label="Páginas de turnos por resolver">
        {cursor && <Link className="admin-control" href="/admin/turno/pendientes">Volver al inicio</Link>}
        {turnos.length > 25 && <Link className="admin-control" href={`/admin/turno/pendientes?despues=${encodeURIComponent(turnos[24].id)}`}>Siguiente página</Link>}
      </nav>
    </section>
  );
}
