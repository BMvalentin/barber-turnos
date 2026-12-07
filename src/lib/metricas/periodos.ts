import { z } from "zod";
import { desplazarFecha, fechaCivil } from "@/lib/finanzas/fechas";
import { monedaFinanciera } from "@/lib/finanzas/moneda";
import { obtenerFechaSola } from "@/lib/utils/obtener-fecha-sola";

export const PESTANAS = {
  resumen: "Resumen", ingresos: "Ingresos", egresos: "Egresos", resultados: "Resultados",
  servicios: "Servicios y clientes", empleados: "Empleados",
} as const;

export const PERIODOS = {
  hoy: "Hoy", ayer: "Ayer", semana: "Esta semana", "semana-anterior": "Semana anterior",
  mes: "Este mes", "mes-anterior": "Mes anterior", "30-dias": "Últimos 30 días",
  "3-meses": "Últimos 3 meses", "6-meses": "Últimos 6 meses", anio: "Este año",
  "mes-especifico": "Mes y año", personalizado: "Rango personalizado",
} as const;

export const idMetrica = z.string().min(1).max(191);
const idOpcional = idMetrica.optional().catch(undefined);
const fechaMetrica = fechaCivil.refine((fecha) => fecha >= "2010-01-01");
const esquema = z.object({
  vista: z.enum(Object.keys(PESTANAS) satisfies string[]).catch("resumen"),
  periodo: z.enum(Object.keys(PERIODOS) satisfies string[]).catch("mes"),
  mes: z.string().regex(/^20(?:1\d|[2-9]\d)-(0[1-9]|1[0-2])$/).optional().catch(undefined),
  desde: fechaMetrica.optional().catch(undefined), hasta: fechaMetrica.optional().catch(undefined),
  moneda: monedaFinanciera.catch("ARS"), comparar: z.enum(["si", "no"]).catch("si"),
  categoria: idOpcional, medio: idOpcional, empleado: idOpcional, servicio: idOpcional,
  tipo: z.enum(["INGRESO", "EGRESO"]).optional().catch(undefined),
  origen: z.enum(["MANUAL", "AUTOMATICO", "TURNO", "LIQUIDACION"]).optional().catch(undefined),
  nivel: z.enum(["dia", "semana", "mes"]).optional().catch(undefined),
  historial: z.enum(["6", "12"]).catch("6"),
  detalle: z.enum(["caja", "agenda", "pagos"]).optional().catch(undefined),
  dia: fechaMetrica.optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(1000).catch(1),
});

export type VistaMetricas = keyof typeof PESTANAS;
export type RangoMetricas = { desde: string; hasta: string };
const civil = (fecha: string) => new Date(`${fecha}T00:00:00Z`);
export const diasCalendario = ({ desde, hasta }: RangoMetricas) => Math.round((civil(hasta).getTime() - civil(desde).getTime()) / 86400000) + 1;
export function moverMes(fecha: string, meses: number) {
  const inicio = civil(`${fecha.slice(0, 7)}-01`);
  inicio.setUTCMonth(inicio.getUTCMonth() + meses);
  return inicio.toISOString().slice(0, 10);
}
const finMes = (fecha: string) => desplazarFecha(moverMes(fecha, 1), -1);
export function inicioSemana(fecha: string) {
  return desplazarFecha(fecha, -((civil(fecha).getUTCDay() + 6) % 7));
}

export function leerFiltrosMetricas(entrada: unknown, ahora = new Date()) {
  const filtros = esquema.parse(entrada);
  const vista = z.enum(["resumen", "ingresos", "egresos", "resultados", "servicios", "empleados"]).catch("resumen").parse(filtros.vista);
  const hoy = obtenerFechaSola(ahora);
  const mesActual = moverMes(hoy, 0);
  const semana = inicioSemana(hoy);
  const ayer = desplazarFecha(hoy, -1);
  const anterior = moverMes(hoy, -1);
  const mes = filtros.periodo === "mes-especifico" && filtros.mes && filtros.mes <= hoy.slice(0, 7) ? `${filtros.mes}-01` : undefined;
  const opciones = {
    hoy: { desde: hoy, hasta: hoy },
    ayer: { desde: ayer, hasta: ayer },
    semana: { desde: semana, hasta: hoy },
    "semana-anterior": { desde: desplazarFecha(semana, -7), hasta: desplazarFecha(semana, -1) },
    mes: { desde: mesActual, hasta: hoy },
    "mes-anterior": { desde: anterior, hasta: finMes(anterior) },
    "30-dias": { desde: desplazarFecha(hoy, -29), hasta: hoy },
    "3-meses": { desde: moverMes(hoy, -2), hasta: hoy },
    "6-meses": { desde: moverMes(hoy, -5), hasta: hoy },
    anio: { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy },
  };
  const rangoPersonal = filtros.desde && filtros.hasta ? { desde: filtros.desde, hasta: filtros.hasta } : null;
  const rangoValido = rangoPersonal && rangoPersonal.desde <= rangoPersonal.hasta && rangoPersonal.hasta <= hoy && diasCalendario(rangoPersonal) <= 366;
  const periodo = z.enum(["hoy", "ayer", "semana", "semana-anterior", "mes", "mes-anterior", "30-dias", "3-meses", "6-meses", "anio", "mes-especifico", "personalizado"]).catch("mes").parse(filtros.periodo);
  const rango = mes ? { desde: mes, hasta: mes === mesActual ? hoy : finMes(mes) }
    : periodo === "personalizado" ? (rangoValido ? rangoPersonal : opciones.mes)
    : periodo === "mes-especifico" ? opciones.mes : opciones[periodo];
  const dias = diasCalendario(rango);
  let comparable = rango;
  let previo = { desde: desplazarFecha(rango.desde, -dias), hasta: desplazarFecha(rango.desde, -1) };
  if (mes || periodo === "mes" || periodo === "mes-anterior" || periodo === "mes-especifico") {
    const inicioPrevio = moverMes(rango.desde, -1);
    if (rango.hasta === finMes(rango.desde)) {
      previo = { desde: inicioPrevio, hasta: finMes(inicioPrevio) };
    } else {
      const equivalentes = Math.min(dias, Number(finMes(inicioPrevio).slice(-2)));
      comparable = { ...rango, hasta: desplazarFecha(rango.desde, equivalentes - 1) };
      previo = { desde: inicioPrevio, hasta: desplazarFecha(inicioPrevio, equivalentes - 1) };
    }
  }
  if (periodo === "semana" && !mes) {
    previo = { desde: desplazarFecha(rango.desde, -7), hasta: desplazarFecha(rango.hasta, -7) };
  }
  return {
    ...filtros, vista, periodo, mes: mes?.slice(0, 7), hoy, mesActual, rango, comparable,
    previo: filtros.comparar === "si" ? previo : null,
    tipo: vista === "ingresos" ? "INGRESO" as const : vista === "egresos" ? "EGRESO" as const : filtros.tipo,
    nivel: filtros.nivel ?? (dias <= 45 ? "dia" as const : dias <= 100 ? "semana" as const : "mes" as const),
    errorRango: (periodo === "personalizado" && !rangoValido) || (periodo === "mes-especifico" && !mes),
  };
}

export type FiltrosMetricas = ReturnType<typeof leerFiltrosMetricas>;
export function periodoHistorico(filtros: FiltrosMetricas) {
  return { desde: moverMes(filtros.rango.hasta, -(Number(filtros.historial) - 1)), hasta: filtros.rango.hasta };
}
