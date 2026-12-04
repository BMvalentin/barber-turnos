"use client";

import { useActionState, type ReactNode } from "react";
import { guardarConfiguracionModular } from "@/actions/modulos/configuracion.actions";
import { ActionStateInicial } from "@/types/action-state";

export default function FormularioModulos({ revision, children }: { revision: number; children: ReactNode }) {
  const [estado, accion, guardando] = useActionState(guardarConfiguracionModular, ActionStateInicial);

  return (
    <form action={accion}>
      <fieldset disabled={guardando} className="min-w-0 space-y-4" aria-label="Configuración de módulos">
        <input type="hidden" name="revision" value={revision} />
        {children}
        <div className="admin-card space-y-3 p-4">
          <label htmlFor="motivo-cambio-modulos" className="block text-sm font-medium">Motivo del cambio</label>
          <textarea id="motivo-cambio-modulos" name="motivo" required maxLength={500} rows={2}
            className="w-full rounded-lg border border-[var(--admin-border-fuerte)] bg-[var(--admin-item)] p-2 text-sm" />
          {estado.error && (
            <div role="alert" className="space-y-1 text-sm text-[var(--admin-error)]">
              <p>{estado.error}</p>
              {estado.errors?.cambios && <ul className="list-disc pl-5">{estado.errors.cambios.map((mensaje) => <li key={mensaje}>{mensaje}</li>)}</ul>}
            </div>
          )}
          {estado.aviso && <p role="status" className="text-sm">{estado.aviso}</p>}
          <button type="submit" className="admin-accion">{guardando ? "Guardando…" : "Guardar cambios"}</button>
        </div>
      </fieldset>
    </form>
  );
}
