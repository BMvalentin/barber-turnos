"use client";

import { useId } from "react";
import SelectorDesplegable from "@/components/ui/SelectorDesplegable";
import type { OpcionDesplegable } from "@/components/ui/SelectorDesplegable";
import { formatearCentavos } from "@/lib/finanzas/moneda";
import { diferenciaCobroMixto, type BorradorCobroManual } from "@/lib/pagos/cobro-manual";

const MEDIOS: OpcionDesplegable<BorradorCobroManual["medio"]>[] = [
  { valor: "EFECTIVO", etiqueta: "Efectivo" },
  { valor: "TRANSFERENCIA", etiqueta: "Transferencia" },
  { valor: "MIXTO", etiqueta: "Efectivo y transferencia" },
];

const IMPORTES = [
  { clave: "efectivo", nombre: "importeEfectivo", etiqueta: "En efectivo" },
  { clave: "transferencia", nombre: "importeTransferencia", etiqueta: "Por transferencia" },
] as const;

type Props = {
  id?: string;
  etiqueta?: string;
  valor: BorradorCobroManual;
  importe: bigint;
  onChange: (valor: BorradorCobroManual) => void;
  deshabilitado?: boolean;
};

export default function CampoMedioCobroManual({ id, etiqueta = "Medio de pago", valor, importe, onChange, deshabilitado }: Props) {
  const idGenerado = useId();
  const idControl = id ?? idGenerado;
  const diferencia = valor.medio === "MIXTO" ? diferenciaCobroMixto(valor, importe) : undefined;
  const hayDosImportes = Boolean(valor.efectivo && valor.transferencia);
  const resto = diferencia === undefined ? null : formatearCentavos(diferencia < BigInt(0) ? -diferencia : diferencia, "ARS");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={idControl} className="text-[11px] font-semibold uppercase tracking-wider text-[var(--admin-texto-muted)]">
        {etiqueta}
      </label>
      <SelectorDesplegable
        id={idControl}
        name="medioCobroManual"
        etiquetaAria={etiqueta}
        placeholder="Elegí un medio"
        opciones={MEDIOS}
        valor={valor.medio}
        onChange={(medio) => onChange({ ...valor, medio })}
        deshabilitado={deshabilitado}
        obligatorio
        claseBoton="h-11"
      />
      {valor.medio === "MIXTO" && (
        <fieldset className="grid min-w-0 gap-2" disabled={deshabilitado}>
          <legend className="sr-only">Importes del cobro mixto</legend>
          <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-[var(--admin-texto-secundario)]">
            Importe a repartir
            <strong className="text-sm tabular-nums text-[var(--admin-texto-primario)]">{formatearCentavos(importe, "ARS")}</strong>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {IMPORTES.map(({ clave, nombre, etiqueta: etiquetaImporte }) => (
              <label key={clave} className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--admin-texto-secundario)]">
                {etiquetaImporte}
                <input
                  className="admin-control w-full min-w-0 text-base tabular-nums sm:text-sm"
                  name={nombre}
                  inputMode="decimal"
                  value={valor[clave]}
                  onChange={(evento) => onChange({ ...valor, [clave]: evento.currentTarget.value })}
                  required
                />
              </label>
            ))}
          </div>
          <p className="empty:hidden text-xs text-[var(--admin-texto-secundario)]" role="status">
            {diferencia === undefined
              ? (hayDosImportes ? "Ingresá un importe válido y mayor a cero por cada medio." : null)
              : diferencia === BigInt(0) ? "Importe completo" : diferencia > BigInt(0) ? `Faltan ${resto}` : `Sobran ${resto}`}
          </p>
        </fieldset>
      )}
    </div>
  );
}
