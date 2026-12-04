import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { esquemaIdTurno } from "@/lib/mercadopago/procesar-pago-turno";
import { prisma } from "@/lib/prisma";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import { requerirPropietarioOAdmin } from "@/lib/seguridad/requerir-propietario";
import { moduloVisible } from "@/lib/modulos/consultas";
import { obtenerConfigCacheada } from "@/lib/obtener-config-cacheada";
import { obtenerDatosTransferencia } from "@/lib/pagos/obtener-datos-transferencia";
import PagoPendienteTurno from "@/components/turno/PagoPendienteTurno";
import { ESTADOS_PAGO_REINTENTABLES } from "@/lib/constants";

export default async function PagoTurnoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esquemaIdTurno.safeParse(id).success) notFound();
  if (!(await requerirSesion())) redirect(`/login?callbackUrl=${encodeURIComponent(`/pago/turno/${id}`)}`);
  const turno = await prisma.turno.findUnique({ where: { id }, select: {
    id: true, userId: true, horarioReservado: true, estado: true, estadoPago: true, tipoPago: true,
    precioCongelado: true, seniaCongelada: true,
    servicio: { select: { id: true, nombre: true, duracion: true } }, barbero: { select: { id: true, nombre: true } },
  } });
  if (!turno || !(await requerirPropietarioOAdmin(turno.userId))) notFound();
  const aceptaPago = turno.estado === "PENDIENTE" && turno.horarioReservado.getTime() > Date.now() &&
    (ESTADOS_PAGO_REINTENTABLES as readonly string[]).includes(turno.estadoPago);
  const cobros = aceptaPago && await moduloVisible("COBROS_ONLINE");
  const config = cobros ? await obtenerConfigCacheada() : null;

  return <main className="mx-auto max-w-2xl space-y-4 px-4 pb-8 pt-24">
    <h1 className="text-2xl font-semibold">Pago del turno</h1>
    <p>{turno.servicio.nombre} · {turno.barbero.nombre}</p>
    {cobros ? <PagoPendienteTurno turno={{ ...turno, precioCongelado: Number(turno.precioCongelado), seniaCongelada: Number(turno.seniaCongelada) }}
      whatsappPhone={config?.whatsapp ?? ""} datosTransferencia={obtenerDatosTransferencia(config)} />
      : <p>El turno tiene estado de pago {turno.estadoPago}. En este momento no admite un cobro online nuevo.</p>}
    <Link href="/dashboard?tab=turnos" className="admin-control">Mis turnos</Link>
  </main>;
}
