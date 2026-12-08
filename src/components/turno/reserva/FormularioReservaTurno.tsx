"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { PropsFormularioReservaTurno } from "@/components/turno/reserva/tipos";
import { useDisponibilidadHorarios } from "@/hooks/useDisponibilidadHorarios";
import CampoMedioCobroManual from "@/components/turno/CampoMedioCobroManual";
import PanelBarberoServicio from "@/components/turno/reserva/PanelBarberoServicio";
import PanelFechaHorario from "@/components/turno/reserva/PanelFechaHorario";
import ResumenReserva from "@/components/turno/reserva/ResumenReserva";
import { cn } from "@/lib/utils/cn";
import { COBRO_MANUAL_VACIO, cobroManualCompleto, importeAcreditado, requiereMedioCobroManual } from "@/lib/pagos/cobro-manual";

export default function FormularioReservaTurno({
  vistaAdministrativa,
  puedeGestionarTurnos,
  session,
  formRef,
  state,
  formAction,
  sessionId,
  servicios,
  barberos,
  usuarios,
  selectedServicioId,
  selectedBarberoId,
  selectedUserId,
  setSelectedUserId,
  clienteNombre,
  setClienteNombre,
  clienteApellido,
  setClienteApellido,
  serviciosFiltrados,
  handleBarberoChange,
  handleServicioChange,
  onCancelar,
  turnoInicial,
  estadoPago,
  setEstadoPago,
  estadoTurno,
  setEstadoTurno,
}: PropsFormularioReservaTurno) {
  const [cobro, setCobro] = useState(COBRO_MANUAL_VACIO);
  const registrarCobroManual = puedeGestionarTurnos &&
    !(estadoTurno === "CANCELADO" && turnoInicial?.estado !== "CANCELADO") &&
    requiereMedioCobroManual(estadoPago, turnoInicial?.estadoPago);
  const servicio = servicios.find((s) => s.id === selectedServicioId) ?? null;
  const barbero = barberos.find((b) => b.id === selectedBarberoId) ?? null;
  const servicioAsignado = serviciosFiltrados.find((opcion) => opcion.id === selectedServicioId);
  const barberoIds = useMemo(() => barberos.map((opcion) => opcion.id), [barberos]);
  const disponibilidad = useDisponibilidadHorarios({
    manual: vistaAdministrativa,
    duracion: servicioAsignado?.duracion,
    barberoId: selectedBarberoId,
    barberos: barberoIds,
    sessionId,
    userId: selectedUserId,
    turnoInicial,
    usuarioId: session?.user?.id,
    defaultValue: turnoInicial?.horarioReservado.toISOString(),
  });

  const { actualizarTrasConflicto } = disponibilidad;
  const estadoRecibido = useRef(state);
  useEffect(() => {
    if (estadoRecibido.current === state) return;
    estadoRecibido.current = state;
    if (state.horarioNoDisponible) actualizarTrasConflicto(state.horarioNoDisponible);
    if (state.error && vistaAdministrativa) {
      toast.error("Error", { description: state.error });
    }
  }, [actualizarTrasConflicto, state, vistaAdministrativa]);

  const seleccionarServicio = (id: string) => {
    if (id === selectedServicioId) return;
    disponibilidad.validarHorarioParaServicio(serviciosFiltrados.find((opcion) => opcion.id === id)?.duracion);
    handleServicioChange(id);
  };

  const clienteCompleto = puedeGestionarTurnos
    ? selectedUserId === "nuevo"
      ? Boolean(clienteNombre.trim() && clienteApellido.trim())
      : Boolean(selectedUserId)
    : Boolean(session?.user?.id);
  const completo = Boolean(
    selectedServicioId &&
      selectedBarberoId &&
      disponibilidad.fecha &&
      disponibilidad.slotSeleccionado &&
      clienteCompleto,
  );

  const cambiaPrecio = servicio && servicio.id !== turnoInicial?.servicioId &&
    (estadoTurno === "PENDIENTE" || estadoTurno === "CONFIRMADO");
  const total = turnoInicial && !cambiaPrecio ? turnoInicial.precioCongelado : servicio?.precio ?? 0;
  const senia = turnoInicial && !cambiaPrecio ? turnoInicial.seniaCongelada : servicio?.senia ?? 0;
  const importeCobro = registrarCobroManual
    ? importeAcreditado({ estadoPago, precioCongelado: total, seniaCongelada: senia }) -
      (turnoInicial ? importeAcreditado(turnoInicial) : BigInt(0))
    : BigInt(0);
  const cobroCompleto = !registrarCobroManual || cobroManualCompleto(cobro, importeCobro);

  const manejarEnvio = (e: FormEvent<HTMLFormElement>) => {
    if (completo && cobroCompleto) return;
    e.preventDefault();
    if (!selectedBarberoId) {
      toast.error("Elegí un barbero.", {
        description: "Seleccioná el barbero que realizará el turno.",
      });
    } else if (!selectedServicioId) {
      toast.error("Elegí un servicio.", {
        description: "Seleccioná el servicio para tu turno.",
      });
    } else if (!disponibilidad.fecha) {
      toast.error("Elegí una fecha.", {
        description: "Seleccioná el día de tu turno.",
      });
    } else if (!disponibilidad.slotSeleccionado) {
      toast.error("Elegí un horario.", {
        description: "Seleccioná un horario disponible.",
      });
    } else if (!clienteCompleto) {
      toast.error(selectedUserId === "nuevo" ? "Completá los datos del cliente." : "Elegí un cliente.", {
        description: selectedUserId === "nuevo"
          ? "Ingresá el nombre y el apellido del cliente."
          : "Seleccioná el cliente que tomará el turno.",
      });
    } else {
      toast.error(cobro.medio === "MIXTO" ? "Completá los importes del cobro mixto." : "Elegí el medio de pago para registrar el cobro.");
    }
  };

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={manejarEnvio}
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 sm:p-6",
        vistaAdministrativa ? "lg:overflow-hidden" : "reserva-publica overscroll-contain",
      )}
    >
      <input type="hidden" name="servicioId" value={selectedServicioId} />
      <input type="hidden" name="barberoId" value={selectedBarberoId} />
      {turnoInicial && <input type="hidden" name="id" value={turnoInicial.id} />}
      {turnoInicial && <input type="hidden" name="estado" value={estadoTurno} />}
      {turnoInicial && <input type="hidden" name="estadoPagoPrevio" value={turnoInicial.estadoPago} />}
      {puedeGestionarTurnos && <input type="hidden" name="estadoPago" value={estadoPago} />}
      <input
        type="hidden"
        name="horarioReservado"
        value={disponibilidad.slotSeleccionado}
      />

      <div className={cn(
        "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-6",
        vistaAdministrativa ? "lg:min-h-0 lg:flex-1" : "lg:items-start",
      )}>
        <div className={cn("flex min-w-0 flex-col lg:order-2", vistaAdministrativa && "lg:min-h-0 lg:overflow-hidden")}>
          <PanelBarberoServicio
            barberos={barberos}
            selectedBarberoId={selectedBarberoId}
            onSeleccionarBarbero={handleBarberoChange}
            serviciosFiltrados={serviciosFiltrados}
            selectedServicioId={selectedServicioId}
            onSeleccionarServicio={seleccionarServicio}
          />
        </div>

        <div className={cn("flex min-w-0 flex-col lg:order-1", vistaAdministrativa && "lg:min-h-0 lg:overflow-hidden")}>
          <PanelFechaHorario
            disponibilidad={disponibilidad}
            servicioId={selectedServicioId}
            barberoId={selectedBarberoId}
          />
        </div>

        <div className={cn("flex min-w-0 flex-col lg:order-3", vistaAdministrativa && "lg:min-h-0 lg:overflow-y-auto")}>
          <ResumenReserva
            error={vistaAdministrativa ? undefined : state.error}
            servicio={servicio}
            barbero={barbero}
            fecha={disponibilidad.fecha}
            slotSeleccionado={disponibilidad.slotSeleccionado}
            completo={completo && cobroCompleto}
            onCancelar={onCancelar}
            puedeGestionarTurnos={puedeGestionarTurnos}
            usuarios={usuarios}
            selectedUserId={selectedUserId}
            onCambiarCliente={setSelectedUserId}
            clienteNombre={clienteNombre}
            onCambiarClienteNombre={setClienteNombre}
            clienteApellido={clienteApellido}
            onCambiarClienteApellido={setClienteApellido}
            esEdicion={Boolean(turnoInicial)}
            estadoPago={estadoPago}
            onCambiarEstadoPago={(estado) => {
              if (estado !== estadoPago) setCobro(COBRO_MANUAL_VACIO);
              setEstadoPago(estado);
            }}
            campoMedioCobro={registrarCobroManual ? (
              <CampoMedioCobroManual valor={cobro} importe={importeCobro} onChange={setCobro} />
            ) : undefined}
            estadoTurno={estadoTurno}
            onCambiarEstadoTurno={setEstadoTurno}
            total={turnoInicial ? total : undefined}
            clienteUsuario={
              session?.user
                ? {
                    nombre: session.user.name,
                    telefono: session.user.telefono,
                  }
                : undefined
            }
            senia={senia}
          />
        </div>
      </div>
    </form>
  );
}
