import { z } from "zod";
import { importeFinanciero } from "@/lib/finanzas/moneda";
import type { MedioCobroManual } from "@/types/pago";

const CERO = BigInt(0);
const importePositivo = importeFinanciero.refine((importe) => importe > CERO);
const reparto = z.object({ efectivo: importePositivo, transferencia: importePositivo });
const esquemaCobroManual = z.union([z.enum(["EFECTIVO", "TRANSFERENCIA"]), reparto]);

export type CobroManual = z.infer<typeof esquemaCobroManual>;

export type BorradorCobroManual = {
  medio: MedioCobroManual | "MIXTO" | "";
  efectivo: string;
  transferencia: string;
};

export const COBRO_MANUAL_VACIO: BorradorCobroManual = { medio: "", efectivo: "", transferencia: "" };
export const ERROR_MEDIO_COBRO_MANUAL = "Elegí el medio de pago. Para un cobro mixto, ingresá un importe mayor a cero por cada medio.";

export function leerCobroManual(valor: unknown): CobroManual | undefined {
  let datos = valor;
  if (valor instanceof FormData) {
    const medio = valor.get("medioCobroManual");
    datos = medio === "MIXTO"
      ? { efectivo: valor.get("importeEfectivo"), transferencia: valor.get("importeTransferencia") }
      : medio;
  }
  const resultado = esquemaCobroManual.safeParse(datos);
  return resultado.success ? resultado.data : undefined;
}

export function requiereMedioCobroManual(estadoPago: string, estadoPrevio?: string): boolean {
  return estadoPago !== estadoPrevio && (estadoPago === "SEÑADO" || estadoPago === "PAGADO");
}

type ImportesTurno = {
  estadoPago: string;
  tipoPago?: string | null;
  precioCongelado: { toFixed(decimales: number): string };
  seniaCongelada: { toFixed(decimales: number): string };
};

export function importeAcreditado(turno: ImportesTurno): bigint {
  if (turno.estadoPago === "PAGADO" || (turno.estadoPago === "APROBADO" && turno.tipoPago === "TOTAL")) {
    return importeFinanciero.parse(turno.precioCongelado.toFixed(2));
  }
  if (turno.estadoPago === "SEÑADO" || (turno.estadoPago === "APROBADO" && turno.tipoPago === "SEÑA")) {
    return importeFinanciero.parse(turno.seniaCongelada.toFixed(2));
  }
  return CERO;
}

export function diferenciaCobroMixto(datos: BorradorCobroManual, importe: bigint): bigint | undefined {
  const resultado = reparto.safeParse(datos);
  if (resultado.success) return importe - resultado.data.efectivo - resultado.data.transferencia;
}

export function cobroManualCompleto(datos: BorradorCobroManual, importe: bigint): boolean {
  return datos.medio === "MIXTO" ? diferenciaCobroMixto(datos, importe) === CERO : Boolean(datos.medio);
}
