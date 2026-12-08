"use client";

import { ArrowRight, Check, Loader2, LockKeyhole } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import PanelTransferencia from "@/components/turno/PanelTransferencia";
import SelectorMetodoPago from "@/components/turno/SelectorMetodoPago";
import { usePagoTurno } from "@/hooks/usePagoTurno";
import { esTransferenciaConfigurada } from "@/lib/pagos/es-transferencia-configurada";
import { cn } from "@/lib/utils/cn";
import { formatearMoneda } from "@/lib/utils/formatear-moneda";
import type { TipoPago } from "@/types/mercadopago";
import type { DatosTransferencia, MetodoPago } from "@/types/pago";
import type { TurnoCreado } from "@/types/turno";
import { CLASE_ACCION_PRINCIPAL } from "./estilos-estado-pago";

type Props = {
  turno: TurnoCreado;
  transferenciaEnCurso: TipoPago | null;
  datosTransferencia: DatosTransferencia;
  whatsappPhone: string;
};

export default function FormularioPagoTurno({ turno, transferenciaEnCurso, datosTransferencia, whatsappPhone }: Props) {
  const grupoImporte = useId();
  const tituloTransferencia = useRef<HTMLHeadingElement>(null);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>("MERCADO_PAGO");
  const [tipoPago, setTipoPago] = useState<TipoPago>(turno.seniaCongelada > 0 ? "SEÑA" : "TOTAL");
  const pago = usePagoTurno({ whatsappPhone, turnoInicial: turno });
  const transferenciaDisponible = esTransferenciaConfigurada(datosTransferencia);
  const tipoTransferencia = transferenciaEnCurso ?? (pago.transferenciaLista ? tipoPago : null);
  const saldo = Math.max(turno.precioCongelado - turno.seniaCongelada, 0);
  const opciones = [
    { tipo: "SEÑA", etiqueta: "Pagar seña", monto: turno.seniaCongelada },
    { tipo: "TOTAL", etiqueta: "Pagar total", monto: turno.precioCongelado },
  ] satisfies { tipo: TipoPago; etiqueta: string; monto: number }[];
  const importes = opciones.filter(({ monto }) => monto > 0);

  useEffect(() => {
    if (pago.transferenciaLista) tituloTransferencia.current?.focus();
  }, [pago.transferenciaLista]);

  if (tipoTransferencia) {
    return (
      <section aria-labelledby="transferencia-turno">
        <h2 id="transferencia-turno" ref={tituloTransferencia} tabIndex={-1} className="mb-4 text-xl font-semibold sm:text-2xl">
          Transferencia bancaria
        </h2>
        <PanelTransferencia
          turnoCreado={turno}
          tipoPago={tipoTransferencia}
          datosTransferencia={datosTransferencia}
          whatsappPhone={whatsappPhone}
          transferenciaEnCurso={Boolean(transferenciaEnCurso)}
        />
      </section>
    );
  }

  const esMercadoPago = metodoPago === "MERCADO_PAGO";
  return (
    <section aria-labelledby="completar-pago">
      <h2 id="completar-pago" className="mb-4 text-xl font-semibold sm:mb-5 sm:text-2xl">Completá el pago</h2>
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          if (!pago.cargandoPago) void pago.handlePagar(tipoPago, metodoPago);
        }}
      >
        <fieldset disabled={pago.cargandoPago} className="min-w-0 space-y-4 sm:space-y-5">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold">Importe a pagar</legend>
            <div className={cn("grid gap-2.5", importes.length > 1 && "grid-cols-2")}>
              {importes.map(({ tipo, etiqueta, monto }) => {
                const seleccionado = tipo === tipoPago;
                return (
                  <label
                    key={tipo}
                    className={cn(
                      "min-w-0 cursor-pointer rounded-lg border px-3 py-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--page-focus-ring)] has-disabled:cursor-wait sm:p-3",
                      seleccionado
                        ? "border-[var(--admin-border-fuerte)] bg-[var(--tema-primario-suave)] text-[var(--tema-primario-suave-texto)]"
                        : "border-[var(--admin-border)] bg-[var(--admin-item)] hover:bg-[var(--admin-item-hover)]",
                    )}
                  >
                    <input type="radio" name={grupoImporte} value={tipo} checked={seleccionado} onChange={() => setTipoPago(tipo)} className="sr-only" />
                    <span className="flex items-start justify-between gap-1 text-sm font-medium">
                      {etiqueta}
                      {seleccionado && <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
                    </span>
                    <span className="mt-1 block wrap-anywhere text-lg leading-tight font-semibold tabular-nums sm:text-xl">${formatearMoneda(monto)}</span>
                  </label>
                );
              })}
            </div>
            {tipoPago === "SEÑA" && saldo > 0 && (
              <p className="mt-2 text-sm text-[var(--admin-texto-secundario)]">
                El saldo de <strong className="font-semibold tabular-nums">${formatearMoneda(saldo)}</strong> se paga en la barbería.
              </p>
            )}
          </fieldset>

          <SelectorMetodoPago
            valor={metodoPago}
            transferenciaDisponible={transferenciaDisponible}
            onChange={setMetodoPago}
          />

          {pago.errorPago && (
            <p role="alert" className="wrap-anywhere rounded-lg border border-current px-3 py-2 text-sm text-[var(--page-error)]">{pago.errorPago}</p>
          )}

          <div className="border-t border-[var(--admin-border)] pt-4 sm:pt-5">
            <button
              type="submit"
              aria-busy={pago.cargandoPago}
              className={`${CLASE_ACCION_PRINCIPAL} disabled:cursor-wait disabled:opacity-80`}
            >
              {pago.cargandoPago ? "Preparando pago…" : esMercadoPago ? "Continuar con Mercado Pago" : "Ver datos para transferir"}
              {pago.cargandoPago
                ? <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                : <ArrowRight className="size-4" aria-hidden="true" />}
            </button>
            {esMercadoPago && (
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-xs text-[var(--admin-texto-secundario)]">
                <LockKeyhole className="size-3.5 shrink-0" aria-hidden="true" />
                Vas a continuar en el sitio de Mercado Pago.
              </p>
            )}
          </div>
        </fieldset>
      </form>
    </section>
  );
}
