import { fromZonedTime } from "date-fns-tz";
import { z } from "zod";
import { ZONA_HORARIA } from "@/lib/constants";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";

export const fechaCivil = z.iso.date();
export const momentoFinanciero = z.iso.datetime({ local: true, precision: -1 })
  .transform((valor) => fromZonedTime(valor, ZONA_HORARIA));

export function desplazarFecha(fecha: string, dias: number): string {
  const calendario = new Date(`${fecha}T00:00:00Z`);
  calendario.setUTCDate(calendario.getUTCDate() + dias);
  return calendario.toISOString().slice(0, 10);
}

export function rangoFinanciero(desde?: string, hasta?: string) {
  return { gte: desde ? fromZonedTime(`${desde}T00:00:00`, ZONA_HORARIA) : undefined,
    lt: hasta ? fromZonedTime(`${desplazarFecha(hasta, 1)}T00:00:00`, ZONA_HORARIA) : undefined };
}

export function periodosFinancieros(ahora = new Date()) {
  const hoy = obtenerFechaSola(ahora);
  const diaSemana = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  return [
    { nombre: "Hoy", rango: rangoFinanciero(hoy, hoy) },
    { nombre: "Esta semana", rango: rangoFinanciero(desplazarFecha(hoy, -((diaSemana + 6) % 7)), hoy) },
    { nombre: "Este mes", rango: rangoFinanciero(`${hoy.slice(0, 7)}-01`, hoy) },
  ];
}
