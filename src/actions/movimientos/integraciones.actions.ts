"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { incorporarEvento, INTEGRACIONES_FINANCIERAS } from "@/lib/finanzas/integraciones";
import { bloquearCajaAbierta } from "@/lib/finanzas/caja";
import type { ActionState } from "@/types/action-state";

const integracion = z.custom<keyof typeof INTEGRACIONES_FINANCIERAS>((valor) =>
  typeof valor === "string" && Object.hasOwn(INTEGRACIONES_FINANCIERAS, valor));

export async function guardarIntegracion(_estado: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Configuración inválida." };
  const entrada = z.object({ id: integracion, estado: z.enum(["activar", "desactivar"]) }).safeParse(Object.fromEntries(datos));
  if (!entrada.success) return { success: false, error: "Configuración inválida." };
  try {
    const { id, estado } = entrada.data;
    const activa = estado === "activar";
    await prisma.configuracion_integracion_financiera.upsert({ where: { id },
      create: { id, activa, actorId: admin.user.id }, update: { activa, actorId: admin.user.id } });
    revalidatePath("/admin/config/integraciones-financieras");
    revalidatePath("/admin/liquidaciones", "layout");
    return { success: true, aviso: "Integración actualizada." };
  } catch {
    return { success: false, error: "No se pudo actualizar la integración. Intentá de nuevo." };
  }
}

export async function conciliarEventosFinancieros(_estado: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Seleccioná operaciones para conciliar." };
  const seleccion = z.array(z.string().min(1).max(191)).min(1).max(30).safeParse(datos.getAll("evento"));
  if (!seleccion.success) return { success: false, error: "Seleccioná entre una y treinta operaciones." };
  const cajaId = z.uuid().safeParse(datos.get("cajaId"));
  if (!cajaId.success) return { success: false, error: "Abrí una caja para incorporar operaciones." };
  try {
    const incorporados = await prisma.$transaction(async (tx) => {
      const caja = await bloquearCajaAbierta(tx);
      if (caja?.id !== cajaId.data) return null;
      const eventos = await tx.evento_financiero.findMany({ where: { id: { in: seleccion.data } },
        select: { id: true, reversaDe: true }, orderBy: [{ fecha: "asc" }, { id: "asc" }] });
      let total = 0;
      for (const { id } of [...eventos.filter((e) => !e.reversaDe), ...eventos.filter((e) => e.reversaDe)]) {
        const medio = z.string().min(1).max(191).safeParse(datos.get(`medio:${id}`));
        if (await incorporarEvento(tx, id, admin.user.id, caja.id, medio.data)) total++;
      }
      return total;
    });
    if (incorporados === null) return { success: false, error: "La caja cambió o ya se cerró. Actualizá la página." };
    revalidatePath("/admin/config/integraciones-financieras");
    revalidatePath("/admin/movimientos");
    revalidatePath("/admin");
    return { success: true, aviso: `${incorporados} operaciones incorporadas. Revisá el medio de los cobros pendientes y el movimiento de origen de cada reversión.` };
  } catch {
    return { success: false, error: "No se pudo conciliar la selección. Actualizá la página e intentá de nuevo." };
  }
}
