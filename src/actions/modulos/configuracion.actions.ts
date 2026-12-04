"use server";

import { revalidatePath } from "next/cache";
import { actualizarConfiguracionModular } from "@/lib/modulos/actualizar-configuracion";
import type { ActionState } from "@/types/action-state";

export async function guardarConfiguracionModular(_anterior: ActionState, formData: FormData): Promise<ActionState> {
  if (!(formData instanceof FormData)) return { success: false, error: "Configuración inválida." };
  const revision = formData.get("revision");

  try {
    const resultado = await actualizarConfiguracionModular({
      revision: typeof revision === "string" && /^\d{1,10}$/.test(revision) ? Number(revision) : null,
      motivo: formData.get("motivo"),
      cambios: formData.getAll("modulos").map((id) => {
        const valor = typeof id === "string" ? formData.get(id) : null;
        return { id, habilitado: valor === null ? false : valor === "habilitado" ? true : null };
      }),
    });
    if (!resultado.success) return resultado;

    revalidatePath("/", "layout");
    return { ...resultado, aviso: "La configuración se guardó." };
  } catch (error) {
    console.error("No se pudo actualizar la configuración modular:", error instanceof Error ? error.name : "desconocido");
    return { success: false, error: "No se pudo guardar la configuración modular. Intentá de nuevo." };
  }
}
