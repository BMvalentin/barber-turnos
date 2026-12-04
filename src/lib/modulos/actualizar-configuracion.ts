import { prisma } from "@/lib/prisma";
import { obtenerSesionAutenticada } from "@/lib/seguridad/requerir-sesion";
import type { ActionState } from "@/types/action-state";
import { CATALOGO_MODULOS, permiteCambiarModulo } from "./catalogo";
import { esquemaCambioConfiguracion, ID_CONFIGURACION_MODULOS, validarDependenciasModulos, validarEstadosGuardados } from "./configuracion";

const MENSAJE_REVISION = "La configuración cambió. Actualizá la página y volvé a revisar tus cambios.";

export async function actualizarConfiguracionModular(entrada: unknown): Promise<ActionState<{ revision: number }>> {
  const sesion = await obtenerSesionAutenticada();
  const versionAcceso = sesion?.user.versionAccesoPlataforma;
  if (sesion?.user.role !== "DESARROLLADOR" || !versionAcceso) return { success: false, error: "No autorizado" };

  const validacion = esquemaCambioConfiguracion.safeParse(entrada);
  if (!validacion.success) return { success: false, error: "Revisá los módulos seleccionados y el motivo del cambio." };
  const { revision, motivo, cambios } = validacion.data;
  const actorId = sesion.user.id;

  return prisma.$transaction(async (tx) => {
    // Serializa la verificación del permiso con la revocación de Etapa 1.
    const [actor] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM \`user\`
      WHERE id = ${actorId} AND role = 'DESARROLLADOR' AND versionAccesoPlataforma = ${versionAcceso}
      FOR UPDATE
    `;
    if (!actor) return { success: false, error: "No autorizado" };

    // La revisión se lee con el bloqueo tomado para que dos operadores no puedan partir del mismo estado.
    const [configuracion] = await tx.$queryRaw<{ revision: number; estados: unknown }[]>`
      SELECT revision, estados FROM configuracion_modulos WHERE id = ${ID_CONFIGURACION_MODULOS} FOR UPDATE
    `;
    if (!configuracion) return { success: false, error: "La configuración modular todavía no está inicializada." };
    if (configuracion.revision !== revision) return { success: false, error: MENSAJE_REVISION };

    const estados = validarEstadosGuardados(configuracion.estados);
    const cambiosReales = cambios.flatMap(({ id, habilitado }) => estados[id] === habilitado
      ? [] : [{ id, anterior: estados[id], nuevo: habilitado }]);
    if (cambiosReales.length === 0) return { success: false, error: "La configuración se mantiene sin cambios." };

    const bloqueados = cambiosReales.filter(({ id }) => !permiteCambiarModulo(id));
    if (bloqueados.length) return {
      success: false,
      error: "Los controles de estos módulos todavía están bloqueados.",
      errors: { cambios: bloqueados.map(({ id }) => CATALOGO_MODULOS[id].nombre) },
    };

    const estadosNuevos = { ...estados };
    for (const cambio of cambiosReales) estadosNuevos[cambio.id] = cambio.nuevo;
    const faltantes = validarDependenciasModulos(estadosNuevos);
    if (faltantes.length) return {
      success: false,
      error: "Resolvé las dependencias para guardar la configuración.",
      errors: { cambios: faltantes.map(({ modulo, requerido }) => `${CATALOGO_MODULOS[modulo].nombre} requiere ${CATALOGO_MODULOS[requerido].nombre}.`) },
    };

    if (estadosNuevos.RESERVAS_ONLINE && !estadosNuevos.COBROS_ONLINE &&
        (estados.COBROS_ONLINE || !estados.RESERVAS_ONLINE)) {
      const servicioConSenia = await tx.servicio.findFirst({
        where: { estado: true, senia: { gt: 0 } }, select: { id: true },
      });
      if (servicioConSenia) return { success: false, error: "Quitá las señas requeridas de los servicios activos o desactivá Reservas online en el mismo cambio." };
    }

    const fecha = new Date();
    const revisionNueva = revision + 1;
    await tx.configuracion_modulos.update({
      where: { id: ID_CONFIGURACION_MODULOS },
      data: { estados: estadosNuevos, revision: revisionNueva, actorId, modificadaEn: fecha },
    });

    await tx.auditoria_configuracion_modulos.create({
      data: { revision: revisionNueva, actorId, fecha, motivo, cambios: cambiosReales },
    });
    return { success: true, data: { revision: revisionNueva } };
  });
}
