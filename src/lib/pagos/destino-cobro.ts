export function destinoCobroAutorizado(valor: unknown): string | undefined {
  return typeof valor === "string" && /^\/pago\/turno\/[\w-]{1,191}(?:\?origen=admin)?$/.test(valor) ? valor : undefined;
}
