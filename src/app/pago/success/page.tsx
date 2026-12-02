import VistaEstadoPago from "@/components/pago/VistaEstadoPago";
import type { ComponentProps } from "react";

export const maxDuration = 30;

export default function PagoSuccessPage({ searchParams }: Pick<ComponentProps<typeof VistaEstadoPago>, "searchParams">) {
  return VistaEstadoPago({ searchParams, retorno: "success" });
}
