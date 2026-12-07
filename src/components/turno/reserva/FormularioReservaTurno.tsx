"use client";

import { useEffect, useMemo, useRef, type FormEvent } from "react";
import { toast } from "sonner";
import type { PropsFormularioReservaTurno } from "@/components/turno/reserva/tipos";
import { useDisponibilidadHorarios } from "@/hooks/useDisponibilidadHorarios";
import PanelBarberoServicio from "@/components/turno/reserva/PanelBarberoServicio";
import PanelFechaHorario from "@/components/turno/reserva/PanelFechaHorario";
import ResumenReserva from "@/components/turno/reserva/ResumenReserva";
import { cn } from "@/lib/utils/cn";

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

  const senia = turnoInicial
    ? Number(turnoInicial.seniaCongelada)
    : (servicio?.senia ?? 0);

  const manejarEnvio = (e: FormEvent<HTMLFormElement>) => {
    if (completo) return;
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
            completo={completo}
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
            onCambiarEstadoPago={setEstadoPago}
            estadoTurno={estadoTurno}
            onCambiarEstadoTurno={setEstadoTurno}
            total={turnoInicial?.precioCongelado}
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
