import { z } from "zod";

const ESQUEMA_FECHA = z.string().refine((valor) => {
  if (valor === "") return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio
    && fecha.getUTCMonth() === mes - 1
    && fecha.getUTCDate() === dia;
}, "Ingresá una fecha válida.");

export const esquemaConfiguracionDecoracionTemporal = z.object({
  habilitada: z.boolean(),
  inicio: ESQUEMA_FECHA,
  fin: ESQUEMA_FECHA,
  intensidad: z.enum(["suave", "media", "intensa"]),
  elementos: z.record(z.string().min(1), z.boolean()),
});

export const esquemaDecoracionesTemporales = z
  .record(z.string().min(1), esquemaConfiguracionDecoracionTemporal)
  .superRefine((decoraciones, contexto) => {
    for (const [identificador, decoracion] of Object.entries(decoraciones)) {
      if (!decoracion.habilitada) continue;

      if (!decoracion.inicio) {
        contexto.addIssue({
          code: "custom",
          path: [identificador, "inicio"],
          message: "Indicá la fecha de inicio.",
        });
      }
      if (!decoracion.fin) {
        contexto.addIssue({
          code: "custom",
          path: [identificador, "fin"],
          message: "Indicá la fecha de finalización.",
        });
      }
      if (decoracion.inicio && decoracion.fin && decoracion.fin < decoracion.inicio) {
        contexto.addIssue({
          code: "custom",
          path: [identificador, "fin"],
          message: "La fecha de finalización debe ser igual o posterior al inicio.",
        });
      }
    }
  });

export type ConfiguracionDecoracionTemporal = z.infer<typeof esquemaConfiguracionDecoracionTemporal>;
export type DecoracionesTemporales = z.infer<typeof esquemaDecoracionesTemporales>;

export const DECORACIONES_TEMPORALES_PREDETERMINADAS: DecoracionesTemporales = {
  navidad: {
    habilitada: false,
    inicio: "",
    fin: "",
    intensidad: "media",
    elementos: {
      luces: true,
      nieve: true,
      gorroLogo: true,
      saludoFooter: true,
    },
  },
};

export function leerDecoracionesTemporales(valor: unknown): DecoracionesTemporales {
  const resultado = esquemaDecoracionesTemporales.safeParse(valor);
  return resultado.success
    ? { ...DECORACIONES_TEMPORALES_PREDETERMINADAS, ...resultado.data }
    : DECORACIONES_TEMPORALES_PREDETERMINADAS;
}
