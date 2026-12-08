"use client";

import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { actualizarEstadoPagoTurno } from "@/actions/turnos/estado.actions";
import CampoMedioCobroManual from "@/components/turno/CampoMedioCobroManual";
import SelectorDesplegable from "@/components/ui/SelectorDesplegable";
import type { OpcionDesplegable } from "@/components/ui/SelectorDesplegable";
import BadgeEstadoPago from "./BadgeEstadoPago";
import { ESTADOS_PAGO, ESTADOS_PAGO_MANUALES, ESTADOS_TURNO } from "@/lib/constants";
import { COBRO_MANUAL_VACIO, cobroManualCompleto, importeAcreditado, requiereMedioCobroManual } from "@/lib/pagos/cobro-manual";
import { cn } from "@/lib/utils/cn";
import type { ParcheTurnoCache } from "@/lib/admin/turnos-cache-local";
import type { TurnoListado } from "@/types/turno";

type EstadoPago = TurnoListado["estadoPago"];

const ETIQUETAS: Record<EstadoPago, string> = {
  PENDIENTE: "Pendiente",
  SEÑADO: "Señado",
  PAGADO: "Pagado",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
  CANCELADO: "Cancelado",
  EN_ACREDITACION: "En acreditación",
};

interface Props {
  turno: TurnoListado;
  onTurnoActualizado?: (id: string, parche: ParcheTurnoCache) => void;
  vistaAdministrativa?: boolean;
}

export default function SelectorEstadoPagoTurno({ turno, onTurnoActualizado, vistaAdministrativa = false }: Props) {
  const [cargando, setCargando] = useState(false);
  const [estadoPorRegistrar, setEstadoPorRegistrar] = useState<EstadoPago | null>(null);
  const [cobro, setCobro] = useState(COBRO_MANUAL_VACIO);
  const idEstado = useId();
  const idMedio = useId();
  const bloqueado = turno.estadoPago === ESTADOS_PAGO[2] || turno.estado === ESTADOS_TURNO[3];
  const esEstadoManual = ESTADOS_PAGO_MANUALES.some((estado) => estado === turno.estadoPago);
  const opciones: OpcionDesplegable<EstadoPago>[] = [
    ...(!esEstadoManual
      ? [{ valor: turno.estadoPago, etiqueta: `Pago: ${ETIQUETAS[turno.estadoPago]}`, deshabilitado: true }]
      : []),
    ...ESTADOS_PAGO_MANUALES
      .filter((estado) => !(turno.estadoPago === ESTADOS_PAGO[1] && estado === ESTADOS_PAGO[0]))
      .map((estado) => ({ valor: estado, etiqueta: `Pago: ${ETIQUETAS[estado]}` })),
  ];

  useEffect(() => {
    if (estadoPorRegistrar) document.getElementById(idMedio)?.focus();
  }, [estadoPorRegistrar, idMedio]);

  const cerrarRegistro = () => {
    setEstadoPorRegistrar(null);
    setCobro(COBRO_MANUAL_VACIO);
  };

  const cambiarEstado = async (nuevoEstado: EstadoPago, datosCobro?: FormData) => {
    if (
      nuevoEstado === turno.estadoPago || cargando || bloqueado ||
      (turno.estadoPago === ESTADOS_PAGO[1] && nuevoEstado === ESTADOS_PAGO[0])
    ) return;
    setCargando(true);
    try {
      const resultado = await actualizarEstadoPagoTurno(turno.id, nuevoEstado, turno.estadoPago, datosCobro);
      if (resultado.data) {
        onTurnoActualizado?.(turno.id, resultado.data);
      }
      if (resultado.success) {
        cerrarRegistro();
        toast.success(datosCobro ? "Cobro registrado" : "Estado del pago actualizado");
      } else {
        if (resultado.data?.estadoPago && resultado.data.estadoPago !== turno.estadoPago) cerrarRegistro();
        toast.error(resultado.error ?? "No se pudo actualizar el estado del pago");
      }
    } catch {
      toast.error("No se pudo actualizar el estado del pago");
    } finally {
      setCargando(false);
    }
  };

  if (bloqueado) return <BadgeEstadoPago estado={turno.estadoPago} vistaAdministrativa={vistaAdministrativa} />;

  if (estadoPorRegistrar) {
    const esSenia = estadoPorRegistrar === "SEÑADO";
    const esSaldo = turno.estadoPago === "SEÑADO";
    const importe = importeAcreditado({ ...turno, estadoPago: estadoPorRegistrar }) - importeAcreditado(turno);
    const completo = cobroManualCompleto(cobro, importe);
    const esMixto = cobro.medio === "MIXTO";

    return (
      <form
        data-registrando-cobro
        className={cn("grid min-w-0 gap-2", !esMixto && "@sm/cobro:grid-cols-[minmax(0,1fr)_auto] @sm/cobro:items-end")}
        aria-label={esSenia ? "Registrar seña" : esSaldo ? "Registrar saldo" : "Registrar pago"}
        aria-busy={cargando}
        onSubmit={(evento) => {
          evento.preventDefault();
          if (completo) void cambiarEstado(estadoPorRegistrar, new FormData(evento.currentTarget));
        }}
      >
        <CampoMedioCobroManual
          id={idMedio}
          etiqueta={esSenia ? "Medio de la seña" : esSaldo ? "Medio del saldo" : "Medio de pago"}
          valor={cobro}
          importe={importe}
          onChange={setCobro}
          deshabilitado={cargando}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 @sm/cobro:flex @sm/cobro:justify-end">
          <button type="submit" className="admin-accion" disabled={cargando || !completo}>
            {cargando ? "Guardando…" : esSenia ? "Guardar seña" : esSaldo ? "Guardar saldo" : "Guardar pago"}
          </button>
          <button type="button" className="admin-control" disabled={cargando} onClick={() => {
            cerrarRegistro();
            requestAnimationFrame(() => document.getElementById(idEstado)?.focus());
          }}>Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <SelectorDesplegable
      id={idEstado}
      opciones={opciones}
      valor={turno.estadoPago}
      onChange={(valor) => {
        if (requiereMedioCobroManual(valor, turno.estadoPago)) setEstadoPorRegistrar(valor);
        else void cambiarEstado(valor);
      }}
      etiquetaAria="Estado del pago"
      deshabilitado={cargando}
      cargando={cargando}
      className={vistaAdministrativa ? "w-full @sm/cobro:max-w-56" : "w-44"}
      claseBoton={vistaAdministrativa ? "admin-control h-11 bg-[var(--admin-surface)]" : "h-8 rounded-full px-2.5 text-xs"}
    />
  );
}
