"use server";

import { integracionActiva, registrarEventoFinanciero } from "@/lib/finanzas/integraciones";
import { rangoFinanciero } from "@/lib/finanzas/fechas";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { requerirModulo } from "@/lib/modulos/consultas";
import { importeFinanciero } from "@/lib/finanzas/moneda";
import { fechaCivil, momentoFinanciero } from "@/lib/finanzas/fechas";
import { estadoLiquidacion, saldoLiquidacion } from "@/lib/finanzas/saldo-liquidacion";
import type { ActionState } from "@/types/action-state";

const id = z.string().min(1).max(191);
const modalidad = z.enum(["MANUAL", "FIJA", "MIXTA"]);
const pago = {
  solicitud: z.uuid(), medioId: id,
  importe: importeFinanciero.refine((valor) => valor > BigInt(0)),
  fecha: momentoFinanciero.refine((valor) => valor.getTime() <= Date.now()), observaciones: z.string().trim().max(500),
};
const esquema = z.discriminatedUnion("operacion", [
  z.object({ operacion: z.literal("condiciones"), empleadoId: id, modalidad, fijo: importeFinanciero, variable: importeFinanciero,
    bono: importeFinanciero, porcentaje: z.coerce.number().min(0).max(100).multipleOf(0.01) }),
  z.object({ operacion: z.literal("emitir"), empleadoId: id, solicitud: z.uuid(), desde: fechaCivil, hasta: fechaCivil,
    concepto: z.string().trim().min(1).max(200), fijo: importeFinanciero, variable: importeFinanciero,
    bono: importeFinanciero, comision: importeFinanciero, ajuste: importeFinanciero, descuento: z.literal("on").optional(), incluirComisiones: z.literal("on").optional() }),
  z.object({ operacion: z.literal("adelantar"), empleadoId: id, ...pago }),
  z.object({ operacion: z.literal("pagar"), liquidacionId: id, ...pago }),
  z.object({ operacion: z.literal("aplicar"), liquidacionId: id, adelantoId: id }),
  z.object({ operacion: z.literal("anular"), liquidacionId: id, motivo: z.string().trim().min(1).max(500) }),
]);

export async function guardarLiquidacion(_previo: ActionState, formulario: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(formulario instanceof FormData)) return { success: false, error: "Operación inválida." };
  const validacion = esquema.safeParse(Object.fromEntries(formulario));
  if (!validacion.success) return { success: false, error: "Revisá las fechas, importes y datos de la operación." };
  const datos = validacion.data;
  const actorId = admin.user.id;
  try {
    const error = await prisma.$transaction(async (tx) => {
      if ("empleadoId" in datos) {
        await requerirModulo("LIQUIDACIONES_EMPLEADOS", tx);
        const [empleado] = await tx.$queryRaw<{ id: string }[]>`
          SELECT b.id FROM barbero b INNER JOIN \`user\` u ON u.id = b.usuarioId
          WHERE b.id = ${datos.empleadoId} AND u.role = 'EMPLEADO' FOR UPDATE`;
        if (!empleado) return "El empleado no está disponible.";
        if (datos.operacion === "condiciones") {
          const { modalidad: seleccion, fijo, variable, bono, porcentaje } = datos;
          const condiciones = { modalidad: seleccion, fijo, variable, bono, actorId };
          await tx.barbero.update({ where: { id: empleado.id }, data: { porcentajeGanancia: porcentaje } });
          await tx.condiciones_pago_empleado.upsert({ where: { empleadoId: empleado.id },
            create: { empleadoId: empleado.id, ...condiciones }, update: condiciones });
          return null;
        }
        if (datos.operacion === "adelantar") {
          if (!(await tx.medio_financiero.findFirst({ where: { id: datos.medioId, activo: true }, select: { id: true } }))) return "Elegí un medio de pago activo.";
          const pago = await tx.pago_empleado.create({ data: { clave: `adelanto:${actorId}:${datos.solicitud}`, empleadoId: empleado.id,
            medioId: datos.medioId, importe: datos.importe, fecha: datos.fecha, observaciones: datos.observaciones || null, actorId } });
          await registrarEventoFinanciero(tx, { id: `equipo:${pago.id}`, integracion: "PAGOS_MOVIMIENTOS", referencia: pago.id,
            tipo: "EGRESO", importe: pago.importe, medioId: pago.medioId, fecha: pago.fecha, categoriaId: "egreso-adelantos", descripcion: "Adelanto al equipo", actorId });
          return null;
        }
        const { fijo, variable, bono, concepto, desde, hasta } = datos;
        if (desde > hasta) return "Elegí un período válido.";
        const periodo = rangoFinanciero(desde, hasta);
        const comisiones = datos.incluirComisiones && await integracionActiva(tx, "TURNOS_LIQUIDACIONES")
          ? await tx.$queryRaw<{ id: string; importe: bigint }[]>`SELECT id, importe FROM comision_turno
              WHERE empleadoId = ${empleado.id} AND liquidacionId IS NULL AND anuladaEn IS NULL
              AND fecha >= ${periodo.gte} AND fecha < ${periodo.lt} FOR UPDATE`
          : [];
        const comision = comisiones.reduce((suma, item) => suma + item.importe, datos.comision);
        const ajuste = datos.descuento ? -datos.ajuste : datos.ajuste;
        const total = fijo + variable + bono + comision + ajuste;
        if (total <= BigInt(0) || desde > hasta) return "Elegí un período válido y un total mayor a cero.";
        const perfil = await tx.barbero.findUniqueOrThrow({ where: { id: empleado.id },
          select: { porcentajeGanancia: true, condicionesPago: { select: { modalidad: true } } } });
        const emitida = await tx.liquidacion_empleado.create({ data: {
          clave: `liquidacion:${actorId}:${datos.solicitud}`, empleadoId: empleado.id, desde: new Date(desde), hasta: new Date(hasta),
          periodoVigente: `${desde}:${hasta}`, concepto, modalidad: perfil.condicionesPago?.modalidad ?? "MANUAL",
          fijo, variable, bono, comision, ajuste, total, porcentaje: perfil.porcentajeGanancia, actorId,
        } });
        if (comisiones.length) await tx.comision_turno.updateMany({ where: { id: { in: comisiones.map((item) => item.id) } }, data: { liquidacionId: emitida.id } });
        return null;
      }

      // Estas operaciones resuelven una obligación existente y siguen disponibles con el módulo apagado.
      const [bloqueada] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM liquidacion_empleado WHERE id = ${datos.liquidacionId} FOR UPDATE`;
      if (!bloqueada) return "No se encontró la liquidación.";
      const liquidacion = await tx.liquidacion_empleado.findUniqueOrThrow({ where: { id: bloqueada.id } });
      const saldo = saldoLiquidacion(liquidacion);
      if (saldo <= BigInt(0)) return "La liquidación ya está cerrada.";

      if (datos.operacion === "anular") {
        if (liquidacion.pagado > BigInt(0) || liquidacion.aplicado > BigInt(0)) return "La liquidación tiene pagos o adelantos aplicados. Registrá un ajuste auditado en el próximo período.";
        await tx.liquidacion_empleado.update({ where: { id: liquidacion.id }, data: { estado: "ANULADA", periodoVigente: null,
          anuladaEn: new Date(), anuladaPor: actorId, motivoAnulacion: datos.motivo } });
        await tx.comision_turno.updateMany({ where: { liquidacionId: liquidacion.id }, data: { liquidacionId: null } });
      } else if (datos.operacion === "pagar") {
        if (datos.importe > saldo) return "El importe supera el saldo pendiente.";
        if (!(await tx.medio_financiero.findFirst({ where: { id: datos.medioId, activo: true }, select: { id: true } }))) return "Elegí un medio de pago activo.";
        const pago = await tx.pago_empleado.create({ data: { clave: `pago:${actorId}:${datos.solicitud}`, empleadoId: liquidacion.empleadoId,
          liquidacionId: liquidacion.id, medioId: datos.medioId, importe: datos.importe, fecha: datos.fecha,
          observaciones: datos.observaciones || null, actorId } });
        await registrarEventoFinanciero(tx, { id: `equipo:${pago.id}`, integracion: "PAGOS_MOVIMIENTOS", referencia: pago.id,
          tipo: "EGRESO", importe: pago.importe, medioId: pago.medioId, fecha: pago.fecha, categoriaId: "egreso-sueldos", descripcion: "Pago al equipo", actorId });
        const pagado = liquidacion.pagado + datos.importe;
        await tx.liquidacion_empleado.update({ where: { id: liquidacion.id }, data: { pagado,
          estado: estadoLiquidacion(liquidacion.total, pagado, liquidacion.aplicado) } });
      } else if (datos.operacion === "aplicar") {
        const [adelanto] = await tx.$queryRaw<{ id: string; importe: bigint }[]>`
          SELECT id, importe FROM pago_empleado WHERE id = ${datos.adelantoId} AND empleadoId = ${liquidacion.empleadoId}
          AND liquidacionId IS NULL AND aplicadoAId IS NULL AND anuladoEn IS NULL FOR UPDATE`;
        if (!adelanto || adelanto.importe > saldo) return "El adelanto ya fue aplicado, pertenece a otro empleado o supera el saldo pendiente.";
        await tx.pago_empleado.update({ where: { id: adelanto.id }, data: { aplicadoAId: liquidacion.id,
          aplicadoPor: actorId, aplicadoEn: new Date() } });
        const aplicado = liquidacion.aplicado + adelanto.importe;
        await tx.liquidacion_empleado.update({ where: { id: liquidacion.id }, data: { aplicado,
          estado: estadoLiquidacion(liquidacion.total, liquidacion.pagado, aplicado) } });
      }
      return null;
    });
    if (error) return { success: false, error };
    revalidatePath("/admin/liquidaciones", "layout");
    revalidatePath("/admin/mis-liquidaciones");
    revalidatePath("/admin");
    revalidatePath("/admin/movimientos");
    return { success: true, aviso: "Operación guardada." };
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") return { success: false, error: "Ya existe un registro para esta solicitud o período." };
    return { success: false, error: "No se pudo guardar la operación. Revisá el estado del módulo y de la liquidación." };
  }
}
