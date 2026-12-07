"use client";

import { useActionState } from "react";
import { guardarAvisosTurnos } from "@/actions/notificaciones/configuracion.actions";
import { ActionStateInicial } from "@/types/action-state";

export default function FormularioAvisosTurnos({ opciones }: {
  opciones: { id: string; etiqueta: string; habilitada: boolean }[];
}) {
  const [estado, accion, pendiente] = useActionState(guardarAvisosTurnos, ActionStateInicial);
  return (
    <form action={accion} className="admin-card p-4 sm:p-6">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="mb-2 font-semibold">Eventos y canales</legend>
        {opciones.map(({ id, etiqueta, habilitada }) => (
          <label key={id} className="flex items-center gap-3 py-1 text-sm">
            <input type="checkbox" name="activo" value={id} defaultChecked={habilitada} /> {etiqueta}
          </label>
        ))}
        <p className="text-sm text-[var(--admin-texto-secundario)]">Los correos de cancelación para el cliente y el empleado se mantienen disponibles.</p>
        {estado.error && <p role="alert">{estado.error}</p>}
        {estado.aviso && <p role="status">{estado.aviso}</p>}
        <button className="admin-accion" type="submit">{pendiente ? "Guardando…" : "Guardar avisos"}</button>
      </fieldset>
    </form>
  );
}
