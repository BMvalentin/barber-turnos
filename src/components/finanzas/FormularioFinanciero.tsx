"use client";

import { useActionState, type ReactNode } from "react";
import { ActionStateInicial, type ActionState } from "@/types/action-state";

export default function FormularioFinanciero({ accion, texto, children }: {
  accion: (estado: ActionState, datos: FormData) => Promise<ActionState>;
  texto: string;
  children: ReactNode;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, ActionStateInicial);
  return <form action={enviar} className="space-y-3">
    <fieldset disabled={pendiente} className="min-w-0 space-y-3">
      {children}
      <button type="submit" className="admin-accion">{pendiente ? "Guardando…" : texto}</button>
    </fieldset>
    {estado.error && <p className="text-sm text-[var(--admin-error)]" role="alert">{estado.error}</p>}
    {estado.aviso && <p className="text-sm" role="status">{estado.aviso}</p>}
  </form>;
}
