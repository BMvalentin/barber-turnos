"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { estadoLiquidacion } from "@/lib/finanzas/saldo-liquidacion";
import { bloquearCajaAbierta } from "@/lib/finanzas/caja";
import { registrarEventoFinanciero } from "@/lib/finanzas/integraciones";
import type { ActionState } from "@/types/action-state";

const correccion = z.object({ id: z.string().min(1).max(191), motivo: z.string().trim().min(1).max(500) });

export async function anularPagoEmpleado(_estado: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Operación inválida." };
  const entrada = correccion.safeParse(Object.fromEntries(datos));
  if (!entrada.success) return { success: false, error: "Indicá el motivo de la anulación." };
  const { id, motivo } = entrada.data;
  const ahora = new Date();
  const actor = admin.user.id;
  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const caja = await bloquearCajaAbierta(tx);
      const [referencia] = await tx.$queryRaw<{ liquidacionId: string | null }[]>`
        SELECT liquidacionId FROM pago_empleado WHERE id = ${id}`;
      if (referencia?.liquidacionId) {
        await tx.$queryRaw`SELECT id FROM liquidacion_empleado WHERE id = ${referencia.liquidacionId} FOR UPDATE`;
      }
      const [pago] = await tx.$queryRaw<{ liquidacionId: string | null; importe: bigint }[]>`
        SELECT liquidacionId, importe FROM pago_empleado
        WHERE id = ${id} AND anuladoEn IS NULL AND aplicadoAId IS NULL FOR UPDATE`;
      if (!pago) return false;
      // La liquidación se bloquea antes del pago, igual que en el registro y la aplicación de adelantos.
      if (pago.liquidacionId) {
        const [liquidacion] = await tx.$queryRaw<{ total: bigint; pagado: bigint; aplicado: bigint }[]>`
          SELECT total, pagado, aplicado FROM liquidacion_empleado WHERE id = ${pago.liquidacionId} FOR UPDATE`;
        if (!liquidacion || pago.importe > liquidacion.pagado) return false;
        const pagado = liquidacion.pagado - pago.importe;
        await tx.liquidacion_empleado.update({ where: { id: pago.liquidacionId },
          data: { pagado, estado: estadoLiquidacion(liquidacion.total, pagado, liquidacion.aplicado) } });
      }
      const idEvento = `equipo:${id}`;
      const [evento] = await tx.$queryRaw<{ movimientoId: string | null }[]>`
        SELECT movimientoId FROM evento_financiero WHERE id = ${idEvento} FOR UPDATE`;
      const movimiento = evento?.movimientoId
        ? await tx.movimiento.findUniqueOrThrow({ where: { id: evento.movimientoId }, select: { id: true, cajaId: true, medioId: true } })
        : null;
      if (movimiento?.cajaId && movimiento.cajaId !== caja?.id) {
        await registrarEventoFinanciero(tx, {
          id: `anulacion:${idEvento}`, integracion: "PAGOS_MOVIMIENTOS", referencia: id,
          tipo: "INGRESO", importe: pago.importe, medioId: movimiento.medioId, fecha: ahora,
          categoriaId: "ingreso-varios", descripcion: "Corrección de pago al equipo", actorId: actor, reversaDe: idEvento,
        }, caja);
      } else {
        if (movimiento) await tx.movimiento.update({ where: { id: movimiento.id },
          data: { anuladoEn: ahora, anuladoPor: actor, motivoAnulacion: motivo } });
        if (evento) await tx.evento_financiero.update({ where: { id: idEvento }, data: { anuladoEn: ahora } });
      }
      await tx.pago_empleado.update({ where: { id }, data: { anuladoEn: ahora, anuladoPor: actor, motivoAnulacion: motivo } });
      return true;
    });
    if (!resultado) return { success: false, error: "El registro ya fue anulado o el adelanto está aplicado." };
    revalidatePath("/admin/liquidaciones", "layout");
    revalidatePath("/admin/mis-liquidaciones");
    revalidatePath("/admin/movimientos");
    revalidatePath("/admin/config/integraciones-financieras");
    revalidatePath("/admin");
    return { success: true, aviso: "Registro anulado. Se conservó el historial." };
  } catch {
    return { success: false, error: "No se pudo anular el registro de pago." };
  }
}
