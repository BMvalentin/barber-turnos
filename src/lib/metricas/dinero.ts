export const cero = BigInt(0);

export function centavos(valor: bigint | number | string | null | { toFixed: (digitos: number) => string }): bigint {
  if (valor === null) return cero;
  return typeof valor === "object" ? BigInt(valor.toFixed(0)) : BigInt(valor);
}

export function dividir(importe: bigint, divisor: number): bigint | null {
  if (divisor <= 0) return null;
  const d = BigInt(divisor);
  const absoluto = importe < cero ? -importe : importe;
  return ((absoluto + d / BigInt(2)) / d) * (importe < cero ? -BigInt(1) : BigInt(1));
}

export function porcentaje(importe: bigint, base: bigint): number | null {
  if (base <= cero) return null;
  return Number((importe * BigInt(10000)) / base) / 100;
}

export const porcentajeTexto = (valor: number | null) => valor === null ? "—"
  : new Intl.NumberFormat("es-AR", { style: "percent", maximumFractionDigits: 2 }).format(valor / 100);
