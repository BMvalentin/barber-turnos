"use client";

import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { CreditCard } from "lucide-react";
import ModalPagoTurno from "@/components/turno/ModalPagoTurno";
import { usePagoTurno } from "@/hooks/usePagoTurno";
import { ESTADOS_PAGO_REINTENTABLES, ESTADOS_TURNO } from "@/lib/constants";
import type { DatosTransferencia } from "@/types/pago";
import type { TurnoCreado, TurnoListado } from "@/types/turno";
import type { ParcheTurnoCache } from "@/lib/admin/turnos-cache-local";

type TurnoCobrable = Pick<TurnoListado, "id" | "precioCongelado" | "seniaCongelada" | "horarioReservado" | "estado" | "estadoPago" | "tipoPago" | "servicio" | "barbero">;

type Props = {
  turno: TurnoCobrable;
  whatsappPhone: string;
  datosTransferencia: DatosTransferencia;
  mostrarAvisoSeniaPendiente?: boolean;
  vistaAdministrativa?: boolean;
  onTurnoActualizado?: (id: string, parche: ParcheTurnoCache) => void;
};

const ESTILO_TEMAS = {
  "--primary": "var(--page-primary)",
  "--secondary": "var(--page-secondary)",
  "--primary-foreground": "var(--page-primary-foreground)",
  "--primary-tinta": "var(--page-primary-tinta)",
} as CSSProperties;

function puedeCompletarPago(turno: TurnoCobrable): boolean {
  return turno.estado === ESTADOS_TURNO[0] &&
    new Date(turno.horarioReservado).getTime() > Date.now() &&
    (ESTADOS_PAGO_REINTENTABLES as readonly string[]).includes(turno.estadoPago);
}

export default function PagoPendienteTurno({
  turno,
  whatsappPhone,
  datosTransferencia,
  mostrarAvisoSeniaPendiente = true,
  vistaAdministrativa = false,
  onTurnoActualizado,
}: Props) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const turnoCreado: TurnoCreado = {
    id: turno.id,
    precioCongelado: turno.precioCongelado,
    seniaCongelada: turno.seniaCongelada,
    horarioReservado: turno.horarioReservado,
    estado: turno.estado,
    estadoPago: turno.estadoPago,
    tipoPago: turno.tipoPago,
    servicioNombre: turno.servicio?.nombre,
    barberoNombre: turno.barbero?.nombre,
  };
  const pago = usePagoTurno({
    whatsappPhone,
    turnoInicial: turnoCreado,
    onTurnoActualizado,
  });

  if (!puedeCompletarPago(turno) && !abierto) return null;

  const cerrar = () => {
    pago.setTransferenciaLista(false);
    setAbierto(false);
    if (!onTurnoActualizado) router.refresh();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-haspopup="dialog"
        className={vistaAdministrativa
          ? "flex items-center gap-1.5 rounded-lg bg-[var(--page-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--page-primary-foreground)] transition-colors hover:bg-[var(--page-primary-hover)]"
          : "flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--admin-border-fuerte)] bg-[var(--page-primary)] px-3 py-1.5 text-sm font-semibold text-[var(--page-primary-foreground)] transition-colors duration-150 hover:bg-[var(--page-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--page-focus-ring)]"}
      >
        <CreditCard className={vistaAdministrativa ? "size-3.5 shrink-0" : "size-4 shrink-0"} aria-hidden="true" />
        Completar pago
      </button>

      {abierto && (
        <div style={ESTILO_TEMAS}>
          <ModalPagoTurno
            esPagoPendiente={!vistaAdministrativa}
            vistaAdministrativa={vistaAdministrativa}
            turnoCreado={turnoCreado}
            cargandoPago={pago.cargandoPago}
            errorPago={pago.errorPago}
            transferenciaLista={pago.transferenciaLista}
            datosTransferencia={datosTransferencia}
            mostrarAvisoSeniaPendiente={mostrarAvisoSeniaPendiente}
            whatsappPhone={whatsappPhone}
            onPagar={pago.handlePagar}
            onVolverTransferencia={() => pago.setTransferenciaLista(false)}
            onClose={cerrar}
          />
        </div>
      )}
    </>
  );
}
