"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { ModuloNoDisponibleError, requerirModulo } from "@/lib/modulos/consultas";
import { importeFinanciero, monedaFinanciera } from "@/lib/finanzas/moneda";
import { momentoFinanciero } from "@/lib/finanzas/fechas";
import type { ActionState } from "@/types/action-state";

const identificador = z.string().min(1).max(191);
const tipo = z.enum(["INGRESO", "EGRESO"]);
const movimientoManual = z.object({
  solicitud: z.uuid(), tipo, importe: importeFinanciero.refine((valor) => valor > BigInt(0)),
  moneda: monedaFinanciera, categoriaId: identificador, medioId: identificador,
  fecha: momentoFinanciero, descripcion: z.string().trim().min(1).max(200), observaciones: z.string().trim().max(500),
});

function revalidarMovimientos() {
  revalidatePath("/admin/movimientos");
  revalidatePath("/admin");
}

export async function registrarMovimiento(_previo: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Movimiento inválido." };
  const validacion = movimientoManual.safeParse(Object.fromEntries(datos));
  if (!validacion.success) return { success: false, error: "Revisá el importe y los campos del movimiento." };
  const { solicitud, importe, observaciones, ...movimiento } = validacion.data;
  try {
    const guardado = await prisma.$transaction(async (tx) => {
      await requerirModulo("MOVIMIENTOS", tx);
      const [categoria] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM categoria_movimiento WHERE id = ${movimiento.categoriaId} AND tipo = ${movimiento.tipo} AND activa = TRUE LOCK IN SHARE MODE`;
      const [medio] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM medio_financiero WHERE id = ${movimiento.medioId} AND activo = TRUE LOCK IN SHARE MODE`;
      if (!categoria || !medio) return false;
      await tx.movimiento.create({ data: {
        ...movimiento, clave: `manual:${admin.user.id}:${solicitud}`, centavos: importe,
        actorId: admin.user.id, origen: "MANUAL", observaciones: observaciones || null,
      } });
      return true;
    });
    if (!guardado) return { success: false, error: "Elegí una categoría del tipo indicado y un medio de pago activos." };
    revalidarMovimientos();
    return { success: true, aviso: "Movimiento registrado." };
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      return { success: false, error: "Esta solicitud ya se registró. Revisá el historial." };
    }
    return { success: false, error: "No se pudo registrar el movimiento. Verificá que el módulo esté activo." };
  }
}

export async function anularMovimiento(_previo: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Movimiento inválido." };
  const cambio = z.object({ id: identificador, motivo: z.string().trim().min(1).max(500) }).safeParse(Object.fromEntries(datos));
  if (!cambio.success) return { success: false, error: "Indicá el motivo de la anulación." };
  try {
    const actualizado = await prisma.$transaction(async (tx) => {
      const [movimiento] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM movimiento WHERE id = ${cambio.data.id} AND anuladoEn IS NULL AND origen = 'MANUAL' FOR UPDATE`;
      if (!movimiento) return false;
      await tx.movimiento.update({ where: { id: movimiento.id },
        data: { anuladoEn: new Date(), anuladoPor: admin.user.id, motivoAnulacion: cambio.data.motivo } });
      return true;
    });
    if (!actualizado) return { success: false, error: "El movimiento ya fue anulado o requiere una reversión desde su origen." };
    revalidarMovimientos();
    return { success: true, aviso: "El movimiento original quedó en el historial como anulado." };
  } catch {
    return { success: false, error: "No se pudo anular el movimiento." };
  }
}

export async function guardarCatalogoFinanciero(_previo: ActionState, datos: FormData): Promise<ActionState> {
  const admin = await requerirAdmin();
  if (!admin) return { success: false, error: "No autorizado" };
  if (!(datos instanceof FormData)) return { success: false, error: "Catálogo inválido." };
  const catalogo = z.enum(["categoria", "medio"]).safeParse(datos.get("catalogo"));
  const id = identificador.safeParse(datos.get("id"));
  const nombre = z.string().trim().min(1).max(100).safeParse(datos.get("nombre"));
  const clase = tipo.safeParse(datos.get("tipo"));
  const estado = z.enum(["activar", "desactivar"]).safeParse(datos.get("estado"));
  if (!catalogo.success || (id.success ? !estado.success : !nombre.success || (catalogo.data === "categoria" && !clase.success))) {
    return { success: false, error: "Revisá los datos del catálogo." };
  }
  try {
    await prisma.$transaction(async (tx) => {
      try {
        await requerirModulo("MOVIMIENTOS", tx);
      } catch (error) {
        if (catalogo.data !== "medio" || !(error instanceof ModuloNoDisponibleError) || error.causa !== "deshabilitado") throw error;
        await requerirModulo("LIQUIDACIONES_EMPLEADOS", tx);
      }
      if (catalogo.data === "categoria") {
        if (id.success && estado.success) await tx.categoria_movimiento.update({ where: { id: id.data }, data: { activa: estado.data === "activar" } });
        else if (nombre.success && clase.success) await tx.categoria_movimiento.create({ data: { nombre: nombre.data, tipo: clase.data } });
      } else if (id.success && estado.success) {
        await tx.medio_financiero.update({ where: { id: id.data }, data: { activo: estado.data === "activar" } });
      } else if (nombre.success) await tx.medio_financiero.create({ data: { nombre: nombre.data } });
    });
    revalidarMovimientos();
    revalidatePath("/admin/liquidaciones", "layout");
    return { success: true, aviso: "Catálogo actualizado." };
  } catch {
    return { success: false, error: "No se pudo guardar el catálogo. Revisá si el nombre ya existe y si el módulo está activo." };
  }
}
