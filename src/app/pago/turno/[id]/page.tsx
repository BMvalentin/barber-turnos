import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import FormularioPagoTurno from "@/components/pago/FormularioPagoTurno";
import ResumenPagoTurno from "@/components/pago/ResumenPagoTurno";
import EstadoPagoTurno from "@/components/pago/EstadoPagoTurno";
import { esquemaIdTurno } from "@/lib/mercadopago/procesar-pago-turno";
import { prisma } from "@/lib/prisma";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { requerirPropietarioOAdmin } from "@/lib/seguridad/requerir-propietario";
import { obtenerConfigCacheada } from "@/lib/obtener-config-cacheada";
import { obtenerDatosTransferencia } from "@/lib/pagos/obtener-datos-transferencia";
import { esTransferenciaConfigurada } from "@/lib/pagos/es-transferencia-configurada";
import { ESTADOS_PAGO_REINTENTABLES } from "@/lib/constants";

export default async function PagoTurnoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ origen?: string | string[] }>;
}) {
  const [{ id }, { origen }] = await Promise.all([params, searchParams]);
  if (!esquemaIdTurno.safeParse(id).success) notFound();
  const origenAdmin = origen === "admin";
  if (!(await requerirSesion())) {
    const destino = `/pago/turno/${id}${origenAdmin ? "?origen=admin" : ""}`;
    redirect(`/login?callbackUrl=${encodeURIComponent(destino)}`);
  }
  const turno = await prisma.turno.findUnique({
    where: { id },
    select: {
      userId: true,
      horarioReservado: true,
      estado: true,
      estadoPago: true,
      tipoPago: true,
      metodoPago: true,
      precioCongelado: true,
      seniaCongelada: true,
      servicio: { select: { nombre: true, duracion: true } },
      barbero: { select: { nombre: true } },
    },
  });
  if (!turno || !(await requerirPropietarioOAdmin(turno.userId))) notFound();
  const precioCongelado = Number(turno.precioCongelado);
  const seniaCongelada = Number(turno.seniaCongelada);
  const pasoHorario = turno.horarioReservado.getTime() <= Date.now();
  const estaVigente = turno.estado === "PENDIENTE" && !pasoHorario;
  const aceptaPago = estaVigente && (precioCongelado > 0 || seniaCongelada > 0) &&
    ESTADOS_PAGO_REINTENTABLES.some((estado) => estado === turno.estadoPago);
  const importeTransferencia = turno.tipoPago === "TOTAL" ? precioCongelado : seniaCongelada;
  const transferenciaEnCurso = estaVigente && turno.estadoPago === "EN_ACREDITACION" &&
    turno.metodoPago === "TRANSFERENCIA" && importeTransferencia > 0 &&
    (turno.tipoPago === "SEÑA" || turno.tipoPago === "TOTAL")
    ? turno.tipoPago
    : null;
  const [config, sesionAdmin] = await Promise.all([
    aceptaPago || transferenciaEnCurso ? obtenerConfigCacheada() : null,
    origenAdmin ? requerirAdmin() : null,
  ]);
  const datosTransferencia = obtenerDatosTransferencia(config);
  const puedeMostrarTransferencia = transferenciaEnCurso && esTransferenciaConfigurada(datosTransferencia);

  return (
    <main className="mx-auto min-h-svh max-w-5xl px-4 pt-20 pb-12 sm:px-6 sm:pt-24 sm:pb-20 lg:px-8">
      <Link
        href={sesionAdmin ? "/admin/turno" : "/dashboard?tab=turnos"}
        className="control-publico inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-[var(--admin-texto-secundario)] underline-offset-4 hover:text-[var(--page-bg-foreground)] hover:underline"
      >
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
        {sesionAdmin ? "Volver a turnos" : "Mis turnos"}
      </Link>
      <header className="mt-2 mb-5 sm:mt-3 sm:mb-8">
        <h1 className="text-3xl leading-tight font-semibold sm:text-5xl">Pago del turno</h1>
        {aceptaPago && (
          <p className="mt-2 text-[var(--admin-texto-secundario)]">
            {turno.estadoPago === "RECHAZADO"
              ? "El intento anterior no se acreditó. Podés volver a pagar."
              : "Tu turno se confirma cuando se acredita el pago."}
          </p>
        )}
      </header>
      <div className="grid rounded-2xl border border-[var(--admin-border)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ResumenPagoTurno
          servicio={turno.servicio.nombre}
          barbero={turno.barbero.nombre}
          duracion={turno.servicio.duracion}
          horario={turno.horarioReservado}
          precio={precioCongelado}
        />
        <div className="min-w-0 p-4 sm:p-7 lg:p-8">
          {aceptaPago || puedeMostrarTransferencia ? (
            <FormularioPagoTurno
              key={id}
              turno={{
                id,
                precioCongelado,
                seniaCongelada,
                servicioNombre: turno.servicio.nombre,
                barberoNombre: turno.barbero.nombre,
                horarioReservado: turno.horarioReservado.toISOString(),
              }}
              transferenciaEnCurso={transferenciaEnCurso}
              datosTransferencia={datosTransferencia}
              whatsappPhone={config?.whatsapp ?? ""}
            />
          ) : (
            <EstadoPagoTurno
              turnoId={id}
              estado={turno.estado}
              estadoPago={turno.estadoPago}
              tipoPago={turno.tipoPago}
              metodoPago={turno.metodoPago}
              pasoHorario={pasoHorario}
            />
          )}
        </div>
      </div>
    </main>
  );
}
