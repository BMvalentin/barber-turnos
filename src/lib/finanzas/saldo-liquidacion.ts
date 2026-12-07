type ImportesLiquidacion = { total: bigint; pagado: bigint; aplicado: bigint; estado?: string };

export function saldoLiquidacion(liquidacion: ImportesLiquidacion): bigint {
  return liquidacion.estado === "ANULADA" ? BigInt(0) : liquidacion.total - liquidacion.pagado - liquidacion.aplicado;
}

export function estadoLiquidacion(total: bigint, pagado: bigint, aplicado: bigint) {
  const cubierto = pagado + aplicado;
  return cubierto >= total ? "PAGADA" : cubierto > BigInt(0) ? "PARCIAL" : "PENDIENTE";
}
