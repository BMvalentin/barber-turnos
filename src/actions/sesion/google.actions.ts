"use server";

import { destinoCobroAutorizado } from "@/lib/pagos/destino-cobro";
import { signIn } from "@/auth";

/* Inicia el flujo de Google. El callback valida la aceptación legal firmada
   que se solicita al visitante en su primera visita. */
export async function googleLoginAction(datos: FormData) {
  await signIn("google", { redirectTo: destinoCobroAutorizado(datos.get("destino")) ?? "/dashboard?redireccion=post-login" });
}
