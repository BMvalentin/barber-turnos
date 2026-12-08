import { CalendarDays, Clock3, Scissors, UserRound } from "lucide-react";
import { formatearFecha } from "@/lib/utils/formatear-fecha";
import { formatearHora } from "@/lib/utils/formatear-hora";
import { formatearMoneda } from "@/lib/utils/formatear-moneda";

type Props = {
  servicio: string;
  barbero: string;
  duracion: number;
  horario: Date;
  precio: number;
};

export default function ResumenPagoTurno({ servicio, barbero, duracion, horario, precio }: Props) {
  const detalles = [
    { nombre: "Fecha", valor: formatearFecha(horario), Icono: CalendarDays },
    { nombre: "Hora y duración", valor: `${formatearHora(horario)} h · ${duracion} min`, Icono: Clock3 },
    { nombre: "Barbero", valor: barbero, Icono: UserRound },
  ];

  return (
    <section
      aria-labelledby="detalle-turno"
      className="min-w-0 rounded-t-[calc(var(--radius-2xl)-1px)] border-b border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:p-7 lg:rounded-tr-none lg:rounded-bl-[calc(var(--radius-2xl)-1px)] lg:border-r lg:border-b-0 lg:p-8"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--tema-primario-suave)] text-[var(--tema-primario-suave-texto)] sm:size-12">
          <Scissors className="size-5" aria-hidden="true" />
        </span>
        <h2 id="detalle-turno" className="text-base font-semibold sm:text-lg">Detalle del turno</h2>
      </div>
      <p className="mt-3 wrap-anywhere text-xl leading-tight font-semibold sm:mt-5 sm:text-3xl">{servicio}</p>
      <dl className="mt-3 grid gap-2.5 sm:mt-5 sm:gap-4">
        {detalles.map(({ nombre, valor, Icono }) => (
          <div key={nombre} className="min-w-0">
            <dt className="flex items-start gap-2.5 text-xs text-[var(--admin-texto-secundario)]">
              <Icono className="size-4 shrink-0 text-[var(--page-primary-tinta)]" aria-hidden="true" />
              {nombre}
            </dt>
            <dd className="ml-[1.625rem] wrap-anywhere text-sm font-medium sm:text-base">{valor}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-[var(--admin-border)] pt-3 sm:mt-6 sm:pt-4">
        <dt className="text-sm font-medium text-[var(--admin-texto-secundario)]">Precio del servicio</dt>
        <dd className="min-w-0 wrap-anywhere text-lg leading-tight font-semibold tabular-nums sm:text-2xl">${formatearMoneda(precio)}</dd>
      </dl>
    </section>
  );
}
