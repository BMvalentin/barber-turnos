import { CalendarDays, Snowflake } from "lucide-react";
import { InterruptorAdmin } from "@/components/admin/InterruptorAdmin";
import type {
  ConfiguracionDecoracionTemporal,
  DecoracionesTemporales,
} from "@/lib/decoraciones-temporales/esquema";

interface SeccionDecoracionesTemporalesProps {
  decoraciones: DecoracionesTemporales;
  alCambiar: (identificador: string, configuracion: ConfiguracionDecoracionTemporal) => void;
}

const ELEMENTOS_NAVIDENOS = [
  { id: "luces", etiqueta: "Guirnalda de luces" },
  { id: "nieve", etiqueta: "Nieve animada" },
  { id: "gorroLogo", etiqueta: "Gorro sobre el logo" },
  { id: "saludoFooter", etiqueta: "Saludo navideño en el pie" },
] as const;

const INTENSIDADES = [
  { valor: "suave", etiqueta: "Suave" },
  { valor: "media", etiqueta: "Media" },
  { valor: "intensa", etiqueta: "Intensa" },
] as const;

export default function SeccionDecoracionesTemporales({ decoraciones, alCambiar }: SeccionDecoracionesTemporalesProps) {
  const navidad = decoraciones.navidad;

  if (!navidad) return null;

  const actualizar = (cambios: Partial<ConfiguracionDecoracionTemporal>) => {
    alCambiar("navidad", { ...navidad, ...cambios });
  };

  const actualizarElemento = (id: string, activo: boolean) => {
    actualizar({ elementos: { ...navidad.elementos, [id]: activo } });
  };

  return (
    <section className="min-w-0 border-t border-[var(--admin-border)] pt-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--admin-item)] text-[var(--page-primary-tinta)]">
            <Snowflake className="size-[18px]" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-[var(--admin-texto-primario)]">Decoraciones temporales</h3>
            <p className="mt-1 max-w-prose text-xs leading-5 text-[var(--admin-texto-muted)]">
              Programá una ambientación navideña para el sitio público. Se activa y finaliza según Buenos Aires.
            </p>
          </div>
        </div>
        <InterruptorAdmin
          etiqueta="Activar el modo navideño"
          activo={navidad.habilitada}
          alCambiar={(habilitada) => actualizar({ habilitada })}
        />
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium text-[var(--admin-texto-primario)]">
          <span>Fecha de inicio</span>
          <span className="relative">
            <CalendarDays className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--admin-texto-muted)]" aria-hidden="true" />
            <input
              type="date"
              value={navidad.inicio}
              onChange={(evento) => actualizar({ inicio: evento.target.value })}
              className="admin-control w-full justify-start pl-10 text-left font-normal"
              aria-label="Fecha de inicio del modo navideño"
            />
          </span>
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-[var(--admin-texto-primario)]">
          <span>Fecha de finalización</span>
          <span className="relative">
            <CalendarDays className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--admin-texto-muted)]" aria-hidden="true" />
            <input
              type="date"
              value={navidad.fin}
              onChange={(evento) => actualizar({ fin: evento.target.value })}
              className="admin-control w-full justify-start pl-10 text-left font-normal"
              aria-label="Fecha de finalización del modo navideño"
            />
          </span>
        </label>
      </div>

      <label className="mt-4 grid max-w-sm gap-1.5 text-sm font-medium text-[var(--admin-texto-primario)]">
        <span>Intensidad</span>
        <select
          value={navidad.intensidad}
          onChange={(evento) => {
            const opcion = INTENSIDADES.find((intensidad) => intensidad.valor === evento.target.value);
            if (opcion) actualizar({ intensidad: opcion.valor });
          }}
          className="admin-control w-full justify-between text-left font-normal"
          aria-label="Intensidad de las decoraciones navideñas"
        >
          {INTENSIDADES.map((intensidad) => (
            <option key={intensidad.valor} value={intensidad.valor}>{intensidad.etiqueta}</option>
          ))}
        </select>
      </label>

      <fieldset className="mt-5 grid gap-x-6 gap-y-1 border-t border-[var(--admin-border)] pt-4 sm:grid-cols-2">
        <legend className="sr-only">Elementos navideños</legend>
        {ELEMENTOS_NAVIDENOS.map(({ id, etiqueta }) => (
          <div key={id} className="flex min-h-12 items-center justify-between gap-4">
            <span className="text-sm text-[var(--admin-texto-secundario)]">{etiqueta}</span>
            <InterruptorAdmin
              etiqueta={etiqueta}
              activo={navidad.elementos[id] ?? false}
              alCambiar={(activo) => actualizarElemento(id, activo)}
            />
          </div>
        ))}
      </fieldset>
    </section>
  );
}
