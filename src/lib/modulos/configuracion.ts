import { z } from "zod";
import { CATALOGO_MODULOS, IDS_MODULOS, type IdModulo } from "./catalogo";

export const ID_CONFIGURACION_MODULOS = 1;
export const esquemaIdModulo = z.enum(IDS_MODULOS);
export const esquemaEstadosModulos = z.record(esquemaIdModulo, z.boolean());
export type EstadosModulos = z.infer<typeof esquemaEstadosModulos>;

export function validarEstadosGuardados(estados: unknown): EstadosModulos {
  return esquemaEstadosModulos.parse(typeof estados === "string" ? JSON.parse(estados) : estados);
}

export const esquemaCambioConfiguracion = z.strictObject({
  revision: z.int().min(1).max(2_147_483_646),
  motivo: z.string().trim().min(1).max(500),
  cambios: z.array(z.strictObject({ id: esquemaIdModulo, habilitado: z.boolean() }))
    .min(1).max(IDS_MODULOS.length),
}).refine(({ cambios }) => new Set(cambios.map(({ id }) => id)).size === cambios.length);

export const esquemaCambiosAuditados = z.array(z.strictObject({
  id: esquemaIdModulo,
  anterior: z.boolean(),
  nuevo: z.boolean(),
}));

export function validarDependenciasModulos(estados: EstadosModulos) {
  const faltantes: { modulo: IdModulo; requerido: IdModulo }[] = [];
  for (const modulo of IDS_MODULOS) {
    if (!estados[modulo]) continue;
    for (const requerido of CATALOGO_MODULOS[modulo].requiere) {
      if (!estados[requerido]) faltantes.push({ modulo, requerido });
    }
  }
  return faltantes;
}
