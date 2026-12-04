"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { requerirModulo } from "@/lib/modulos/consultas";
import { incorporarEvento, INTEGRACIONES_FINANCIERAS, leerModulosParaIntegracion } from "@/lib/finanzas/integraciones";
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
    await prisma.$transaction(async (tx) => {
      const { id, estado } = entrada.data;
      const modulos = await leerModulosParaIntegracion(tx);
      const destino = id === "TURNOS_LIQUIDACIONES" ? modulos?.LIQUIDACIONES_EMPLEADOS : modulos?.MOVIMIENTOS;
      if (!destino) throw new Error("Destino inactivo");
      const activa = estado === "activar";
      await tx.configuracion_integracion_financiera.upsert({ where: { id },
        create: { id, activa, actorId: admin.user.id }, update: { activa, actorId: admin.user.id } });
    });
    revalidatePath("/admin/config/integraciones-financieras");
    revalidatePath("/admin/liquidaciones", "layout");
    return { success: true, aviso: "Integración actualizada." };
  } catch {
    return { success: false, error: "No se pudo actualizar la integración. Verificá el estado del módulo de destino." };
  }
}

export async function conciliarEventosFinancieros(_estado: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Seleccioná operaciones para conciliar." };
  const seleccion = z.array(z.string().min(1).max(191)).min(1).max(30).safeParse(datos.getAll("evento"));
  if (!seleccion.success) return { success: false, error: "Seleccioná entre una y treinta operaciones." };
  try {
    const incorporados = await prisma.$transaction(async (tx) => {
      await requerirModulo("MOVIMIENTOS", tx);
      const eventos = await tx.evento_financiero.findMany({ where: { id: { in: seleccion.data } },
        select: { id: true, reversaDe: true }, orderBy: [{ fecha: "asc" }, { id: "asc" }] });
      let total = 0;
      for (const { id } of [...eventos.filter((e) => !e.reversaDe), ...eventos.filter((e) => e.reversaDe)]) {
        if (await incorporarEvento(tx, id, admin.user.id)) total++;
      }
      return total;
    });
    revalidatePath("/admin/config/integraciones-financieras");
    revalidatePath("/admin/movimientos");
    revalidatePath("/admin");
    return { success: true, aviso: `${incorporados} operaciones incorporadas. Una reversión requiere contabilizar primero su ingreso.` };
  } catch {
    return { success: false, error: "No se pudo conciliar la selección. Revisá que Movimientos esté activo." };
  }
}
