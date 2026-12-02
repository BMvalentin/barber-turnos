"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { actualizarEstadoPagoRetorno } from "@/actions/mercadopago/confirmar-pago.actions";
import { CLASE_ACCION_SECUNDARIA } from "./estilos-estado-pago";

export default function ActualizarEstadoPago({ turnoId, paymentId, automatico }: {
  turnoId: string;
  paymentId?: string;
  automatico: boolean;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const enviado = useRef(false);

  useEffect(() => {
    if (automatico && !enviado.current) {
      enviado.current = true;
      formulario.current?.requestSubmit();
    }
  }, [automatico]);

  return (
    <form ref={formulario} action={actualizarEstadoPagoRetorno.bind(null, turnoId, paymentId)}>
      <BotonActualizar />
    </form>
  );
}

function BotonActualizar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${CLASE_ACCION_SECUNDARIA} w-full`}>
      <RefreshCw aria-hidden="true" className="size-4" />
      {pending ? "Verificando pago…" : "Actualizar estado"}
    </button>
  );
}
