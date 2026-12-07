import { z } from "zod";

export const MONEDAS_FINANCIERAS = ["ARS", "USD", "EUR"] as const;
export const monedaFinanciera = z.enum(MONEDAS_FINANCIERAS);

export const importeFinanciero = z.string().trim().regex(/^\d{1,12}(?:[.,]\d{1,2})?$/)
  .transform((importe) => {
    const [entero, decimal = ""] = importe.replace(",", ".").split(".");
    return BigInt(entero) * BigInt(100) + BigInt(decimal.padEnd(2, "0"));
  });

export function formatearCentavos(centavos: bigint, moneda: string): string {
  const cero = BigInt(0);
  const cien = BigInt(100);
  const valor = centavos < cero ? -centavos : centavos;
  const formato = new Intl.NumberFormat("es-AR", { style: "currency", currency: moneda, currencyDisplay: "code" });
  const parteEntera = valor / cien;
  const partes = formato.formatToParts(centavos < cero ? (parteEntera === cero ? -0 : -parteEntera) : parteEntera);
  return partes.map(({ type, value }) => type === "fraction" ? (valor % cien).toString().padStart(2, "0") : value).join("");
}
