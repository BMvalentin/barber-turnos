"use client";

import Link from "next/link";
import { useModulosComerciales } from "@/contextos/modulos-comerciales";
import { useTransition } from "react";
import { Clock } from "lucide-react";
import BadgeEstadoTurno from "./BadgeEstadoTurno";
import BadgeEstadoPago from "./BadgeEstadoPago";
import SelectorEstadoPagoTurno from "./SelectorEstadoPagoTurno";
import MenuAccionesTurno from "./MenuAccionesTurno";
import FilaAgendaTurno from "./FilaAgendaTurno";
import PagoPendienteTurno from "@/components/turno/PagoPendienteTurno";
import { esAdmin } from "@/lib/seguridad/es-admin";
import { formatearHora } from "@/lib/utils/formatear-hora";
import { formatearMoneda } from "@/lib/utils/formatear-moneda";
import { ESTADOS_TURNO } from "@/lib/constants";
import type { TurnoListado } from "@/types/turno";
import type { Session } from "next-auth";
import type { DatosTransferencia } from "@/types/pago";
import type { ParcheTurnoCache } from "@/lib/admin/turnos-cache-local";

interface Props {
  turno: TurnoListado;
  session: Session | null;
  onCancelar: (id: string) => void;
  onCompletar: (id: string) => Promise<void>;
  onConfirmar: (id: string) => void;
  whatsappPhone?: string;
  datosTransferencia?: DatosTransferencia;
  mostrarAvisoSeniaPendiente?: boolean;
  onTurnoActualizado?: (id: string, parche: ParcheTurnoCache) => void;
  mostrarHora?: boolean;
  compacto?: boolean;
  vistaAdministrativa?: boolean;
}

export default function TurnoRow({
  turno,
  session,
  onCancelar,
  onCompletar,
  onConfirmar,
  whatsappPhone = "",
  datosTransferencia,
  mostrarAvisoSeniaPendiente = true,
  onTurnoActualizado,
  mostrarHora = true,
  compacto = false,
  vistaAdministrativa = false,
}: Props) {
  const [completando, iniciarCompletado] = useTransition();
  const esAdminUsuario = vistaAdministrativa && esAdmin(session);
  const esEmpleado = session?.user?.role === "EMPLEADO";
  const esDueno =
    Boolean(session?.user?.id && turno.user?.id === session.user.id && !esAdminUsuario);
  const turnoActivo =
    turno.estado === ESTADOS_TURNO[0] || turno.estado === ESTADOS_TURNO[1];
  const nombreCliente =
    turno.clienteNombre
      ? [turno.clienteNombre, turno.clienteApellido].filter(Boolean).join(" ")
      : turno.user?.name || (turno.user?.esInvitado ? null : turno.user?.email) || "Usuario eliminado";
  const emailVisible = turno.clienteEmail ?? (
    turno.user?.esInvitado ? turno.user.emailContacto : turno.user?.email
  );
  const correoCliente =
    emailVisible && emailVisible !== nombreCliente
      ? emailVisible
      : null;

  const ctaPrincipal =
    esAdminUsuario && turno.estado === ESTADOS_TURNO[0] ? (
      <button
        type="button"
        onClick={() => onConfirmar(turno.id)}
        className={vistaAdministrativa
          ? "admin-accion"
          : "rounded-lg bg-[var(--page-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--page-primary-foreground)] transition-colors hover:bg-[var(--page-primary-80)]"}
      >
        Confirmar
      </button>
    ) : esAdminUsuario && turno.estado === ESTADOS_TURNO[1] ? (
      <button
        type="button"
        disabled={completando}
        aria-busy={completando}
        onClick={() => iniciarCompletado(() => onCompletar(turno.id))}
        className={vistaAdministrativa
          ? "admin-control"
          : "rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 transition-colors enabled:hover:bg-emerald-400/20 disabled:opacity-60"}
      >
        {completando ? "Completando…" : "Completar"}
      </button>
    ) : esDueno && turnoActivo && new Date(turno.horarioReservado).getTime() > Date.now() ? (
      <button
        type="button"
        onClick={() => onCancelar(turno.id)}
        className={vistaAdministrativa
          ? "admin-control text-[var(--admin-error)]"
          : "control-publico min-h-11 rounded-md border border-[var(--admin-border-fuerte)] px-3 text-sm font-semibold text-[var(--page-error)] transition-colors hover:bg-[var(--admin-item-hover)]"}
      >
        Cancelar
      </button>
    ) : null;

  const celular = turno.clienteNombre
    ? turno.clienteTelefono
    : turno.user?.telefono;
  const telefonoCliente = celular ? (
    <a
      href={`https://wa.me/${celular.replace(/\D/g, "")}`}
      target="_blank"
      rel="noopener noreferrer"
      className="block max-w-full break-words text-xs text-[var(--admin-texto-muted)] transition-colors [overflow-wrap:anywhere] hover:text-[var(--page-primary-tinta)]"
    >
      {celular}
    </a>
  ) : (
    <p className="text-xs text-[var(--admin-texto-muted)]">Sin teléfono</p>
  );

  const contacto = (
    <>
      {correoCliente && (
        <a
          href={`mailto:${correoCliente}`}
          className="block max-w-full break-words text-xs text-[var(--admin-texto-muted)] transition-colors [overflow-wrap:anywhere] hover:text-[var(--page-primary-tinta)]"
        >
          {correoCliente}
        </a>
      )}
      {telefonoCliente}
    </>
  );
  const estadoPago = esAdminUsuario
    ? <SelectorEstadoPagoTurno turno={turno} onTurnoActualizado={onTurnoActualizado} vistaAdministrativa={vistaAdministrativa} />
    : <BadgeEstadoPago estado={turno.estadoPago} vistaAdministrativa={vistaAdministrativa} />;
  const formaDePago = turno.metodoPago === "TRANSFERENCIA" && (
    <span className={vistaAdministrativa
      ? "text-xs text-[var(--admin-texto-secundario)]"
      : "inline-flex items-center rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-900"}>
      Transferencia
    </span>
  );
  const importe = (
    <>
      <p className="text-sm font-semibold tabular-nums text-[var(--admin-texto-primario)]">
        ${formatearMoneda(turno.precioCongelado)}
      </p>
      {turno.seniaCongelada > 0 && (
        <p className="text-xs text-[var(--admin-texto-muted)]">
          Seña {formatearMoneda(turno.seniaCongelada)}
        </p>
      )}
    </>
  );
  const { cobros } = useModulosComerciales();
  const acciones = (
    <>
      {esAdminUsuario && cobros && turno.estado === "PENDIENTE" && (
        <Link href={`/pago/turno/${turno.id}`} className="admin-control">Abrir cobro online</Link>
      )}
      {esDueno && cobros && datosTransferencia && (
        <PagoPendienteTurno
          turno={turno}
          whatsappPhone={whatsappPhone}
          datosTransferencia={datosTransferencia}
          mostrarAvisoSeniaPendiente={mostrarAvisoSeniaPendiente}
          vistaAdministrativa={vistaAdministrativa}
          onTurnoActualizado={onTurnoActualizado}
        />
      )}
      {ctaPrincipal}
      {esAdminUsuario && (
        <MenuAccionesTurno
          turno={turno}
          session={session}
          onCancelar={onCancelar}
          onTurnoActualizado={onTurnoActualizado}
          vistaAdministrativa={vistaAdministrativa}
        />
      )}
    </>
  );

  if (vistaAdministrativa) {
    return (
      <FilaAgendaTurno
        turno={turno}
        nombreCliente={nombreCliente}
        contacto={contacto}
        importe={importe}
        estadoPago={estadoPago}
        formaDePago={formaDePago}
        acciones={acciones}
      />
    );
  }

  const inicialBarbero = turno.barbero?.nombre?.charAt(0) || "B";

  return (
    <div
      className={`min-w-0 rounded-xl bg-[var(--admin-item)] ${compacto ? "p-2.5" : "p-3 sm:p-3.5"} transition-colors duration-150 hover:bg-[var(--admin-item-hover)]`}
    >
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-x-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2.5">
            {mostrarHora && (
              <span className="text-sm font-semibold tabular-nums text-[var(--admin-texto-primario)]">
                {formatearHora(turno.horarioReservado)}
              </span>
            )}
            <p className="min-w-0 break-words text-sm font-semibold text-[var(--admin-texto-primario)] [overflow-wrap:anywhere]">
              {nombreCliente}
            </p>
          </div>
          <div className="mt-1 min-w-0 space-y-0.5">
            {contacto}
          </div>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-1.5">
          <BadgeEstadoTurno estado={turno.estado} />
          {estadoPago}
          {formaDePago}
        </div>
      </div>

      <div className={`${compacto ? "mt-2" : "mt-2.5"} flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--admin-texto-secundario)]`}>
        <span className="flex min-w-0 basis-full items-start gap-1.5 sm:basis-auto sm:items-center">
          <Clock className="h-3.5 w-3.5 flex-shrink-0" />
          <span className="min-w-0 break-words [overflow-wrap:anywhere]">
            {turno.servicio?.nombre || "Servicio eliminado"} ·{" "}
            {turno.servicio?.duracion || 0} min
          </span>
        </span>
        {(!esEmpleado || compacto) && (
          <span className="flex min-w-0 basis-full items-center gap-1.5 sm:basis-auto">
            <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[var(--page-primary-20)] text-[10px] font-bold text-[var(--admin-texto-primario)]">
              {inicialBarbero}
            </span>
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">
              {turno.barbero?.nombre || "Barbero eliminado"}
            </span>
          </span>
        )}
      </div>

      <div
        className={`${compacto ? "mt-2" : "mt-2.5"} flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-3`}
      >
        <div className="flex flex-wrap items-baseline gap-x-2">
          {importe}
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-end">
          {acciones}
        </div>
      </div>
    </div>
  );
}
