// components/admin/config/SeccionIdentidad.tsx
import { Building2 } from "lucide-react";
import type { ManejarCambio } from "@/components/admin/config/tipos";

const CLASES_INPUT =
  "w-full rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-elevated)] px-3 py-2.5 text-sm text-[var(--admin-texto-primario)] placeholder:text-[var(--admin-texto-muted)] transition-colors duration-150 hover:border-[var(--admin-border-fuerte)] focus:border-[var(--page-primary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--page-focus-ring)]";

interface SeccionIdentidadProps {
  reservas: boolean;
  nombre: string;
  slogan: string;
  descripcion: string;
  manejarCambio: ManejarCambio;
}

export default function SeccionIdentidad({
  reservas,
  nombre,
  slogan,
  descripcion,
  manejarCambio,
}: SeccionIdentidadProps) {
  return (
    <div>
      <div className="border-b border-[var(--admin-border)] pb-6">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[var(--admin-texto-muted)]" />
          <h2 className="text-lg font-semibold tracking-tight text-[var(--admin-texto-primario)]">
            Datos del negocio
          </h2>
        </div>
        <p className="mt-1 text-sm text-[var(--admin-texto-muted)]">
          {reservas ? "El nombre y la descripción se muestran en el sitio de reservas." : "Identificá el comercio en el panel."}
        </p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="config-nombre" className="mb-1.5 block text-sm font-medium text-[var(--admin-texto-secundario)]">
            Nombre del negocio
          </label>
          <input
            type="text"
            id="config-nombre"
            name="name"
            value={nombre}
            onChange={manejarCambio}
            className={CLASES_INPUT}
          />
        </div>
        {reservas && <div>
          <label htmlFor="config-eslogan" className="mb-1.5 block text-sm font-medium text-[var(--admin-texto-secundario)]">
            Eslogan
          </label>
          <input
            type="text"
            id="config-eslogan"
            name="slogan"
            value={slogan}
            onChange={manejarCambio}
            className={CLASES_INPUT}
          />
        </div>}
      </div>

      {reservas && <div className="mt-4">
        <label htmlFor="config-descripcion" className="mb-1.5 block text-sm font-medium text-[var(--admin-texto-secundario)]">
          Descripción
        </label>
        <textarea
          id="config-descripcion"
          name="description"
          rows={3}
          value={descripcion}
          onChange={manejarCambio}
          className={CLASES_INPUT}
        />
      </div>}
    </div>
  );
}
