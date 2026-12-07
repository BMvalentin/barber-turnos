"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { bloquearCajaAbierta, calcularSaldosCaja } from "@/lib/finanzas/caja";
import { importeFinanciero } from "@/lib/finanzas/moneda";
import type { ActionState } from "@/types/action-state";

function revalidarCaja() {
  revalidatePath("/admin/movimientos");
  revalidatePath("/admin/config/integraciones-financieras");
  revalidatePath("/admin");
}

export async function abrirCaja(_previo: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado." };
  const entrada = z.object({ solicitud: z.uuid(), saldoInicial: importeFinanciero }).safeParse(
    datos instanceof FormData ? Object.fromEntries(datos) : null,
  );
  if (!entrada.success) return { success: false, error: "Ingresá un saldo inicial válido en pesos. Puede ser cero." };

  try {
    const abierta = await prisma.$transaction(async (tx) => {
      if (await bloquearCajaAbierta(tx)) return false;
      if (await tx.caja.findUnique({ where: { id: entrada.data.solicitud }, select: { id: true } })) return false;
      await tx.caja.create({ data: {
        id: entrada.data.solicitud,
        abierta: true,
        saldoInicial: entrada.data.saldoInicial,
        abiertaPor: admin.user.id,
      } });
      return true;
    });
    if (!abierta) return { success: false, error: "Ya hay una caja abierta o esta apertura ya se registró. Actualizá la página." };
    revalidarCaja();
    return { success: true, aviso: "Caja abierta." };
  } catch {
    return { success: false, error: "No se pudo abrir la caja. Actualizá la página e intentá de nuevo." };
  }
}

export async function cerrarCaja(_previo: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado." };
  const entrada = z.uuid().safeParse(datos instanceof FormData ? datos.get("cajaId") : null);
  if (!entrada.success) return { success: false, error: "Caja inválida." };

  try {
    const cerrada = await prisma.$transaction(async (tx) => {
      const caja = await bloquearCajaAbierta(tx);
      if (caja?.id !== entrada.data) return false;
      const saldosCierre = await calcularSaldosCaja(caja, tx);
      await tx.caja.update({ where: { id: caja.id }, data: {
        abierta: null, cerradaEn: new Date(), cerradaPor: admin.user.id, saldosCierre,
      } });
      return true;
    });
    if (!cerrada) return { success: false, error: "La caja ya se cerró o cambió. Actualizá la página." };
    revalidarCaja();
    return { success: true, aviso: "El cierre quedó guardado." };
  } catch {
    return { success: false, error: "No se pudo cerrar la caja. Intentá de nuevo." };
  }
}
