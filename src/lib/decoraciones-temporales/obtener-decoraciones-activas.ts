import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { leerDecoracionesTemporales, type ConfiguracionDecoracionTemporal } from "./esquema";

export const ZONA_HORARIA_DECORACIONES = "America/Argentina/Buenos_Aires";

export type DecoracionTemporalProgramada = ConfiguracionDecoracionTemporal & {
  identificador: string;
  iniciaEn: number;
  expiraEn: number;
};

export function obtenerDecoracionesProgramadas(
  valor: unknown,
  ahora: Date = new Date(),
): DecoracionTemporalProgramada[] {
  const decoraciones = leerDecoracionesTemporales(valor);
  const fechaActual = formatInTimeZone(ahora, ZONA_HORARIA_DECORACIONES, "yyyy-MM-dd");

  return Object.entries(decoraciones).flatMap(([identificador, decoracion]) => {
    if (!decoracion.habilitada || !decoracion.inicio || !decoracion.fin || fechaActual > decoracion.fin) return [];

    const iniciaEn = fromZonedTime(
      `${decoracion.inicio}T00:00:00.000`,
      ZONA_HORARIA_DECORACIONES,
    ).getTime();
    const expiraEn = fromZonedTime(
      `${decoracion.fin}T23:59:59.999`,
      ZONA_HORARIA_DECORACIONES,
    ).getTime() + 1;

    return [{ identificador, iniciaEn, expiraEn, ...decoracion }];
  });
}
