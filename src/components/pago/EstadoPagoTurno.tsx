import { ArrowRight, CalendarX2, CheckCircle2, Clock3, Info } from "lucide-react";
import Link from "next/link";
import { ESTADOS_PAGO_ACREDITADOS } from "@/lib/constants";
import type { TurnoListado } from "@/types/turno";
import { CLASE_ACCION_SECUNDARIA } from "./estilos-estado-pago";

type Props = Pick<TurnoListado, "estado" | "estadoPago" | "tipoPago" | "metodoPago"> & {
  turnoId: string;
  pasoHorario: boolean;
};

function describirEstado({ estado, estadoPago, tipoPago, metodoPago, pasoHorario }: Props) {
  const pagoRegistrado = ESTADOS_PAGO_ACREDITADOS.some((acreditado) => acreditado === estadoPago);

  if (estado === "CANCELADO") {
    return {
      titulo: "Turno cancelado",
      descripcion: pagoRegistrado
        ? "Hay un pago registrado para este turno. Contactá a la barbería para consultar por ese importe."
        : "La reserva fue cancelada y el horario ya no está disponible para pagar.",
      Icono: CalendarX2,
    };
  }
  if (pagoRegistrado) {
    const esSenia = estadoPago === "SEÑADO" || (estadoPago === "APROBADO" && tipoPago === "SEÑA");
    return {
      titulo: esSenia ? "Seña registrada" : "Pago registrado",
      descripcion: esSenia
        ? "La seña ya quedó registrada para este turno. Si queda un saldo, lo abonás en la barbería."
        : "El pago de este turno ya figura en tu reserva.",
      Icono: CheckCircle2,
    };
  }
  if (estadoPago === "EN_ACREDITACION") {
    return metodoPago === "TRANSFERENCIA"
      ? {
          titulo: "Transferencia pendiente",
          descripcion: "Si ya transferiste, enviá el comprobante a la barbería para que pueda verificar el pago.",
          Icono: Clock3,
        }
      : {
          titulo: "Pago en proceso",
          descripcion: "Estamos esperando la confirmación del pago. Podés consultar si hay novedades.",
          Icono: Clock3,
          consultar: true,
        };
  }
  if (estado === "PENDIENTE" && !pasoHorario) {
    return {
      titulo: "Sin importe para pagar",
      descripcion: "Este turno no tiene un importe habilitado para pagar en línea.",
      Icono: Info,
    };
  }
  return {
    titulo: pasoHorario ? "El horario del turno ya pasó" : "Pago no disponible",
    descripcion: "Si necesitás consultar por el pago, contactá a la barbería.",
    Icono: Info,
  };
}

export default function EstadoPagoTurno(props: Props) {
  const { titulo, descripcion, Icono, consultar } = describirEstado(props);

  return (
    <section aria-labelledby="estado-pago-turno" className="max-w-md">
      <Icono className="mb-3 size-6 text-[var(--page-primary-tinta)]" aria-hidden="true" />
      <h2 id="estado-pago-turno" className="text-xl leading-tight font-semibold sm:text-2xl">{titulo}</h2>
      <p className="mt-2 text-[var(--admin-texto-secundario)]">{descripcion}</p>
      {consultar && (
        <Link
          href={`/pago/status?turnoId=${encodeURIComponent(props.turnoId)}`}
          prefetch={false}
          className={`${CLASE_ACCION_SECUNDARIA} mt-5 sm:w-fit`}
        >
          Consultar estado del pago
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}
