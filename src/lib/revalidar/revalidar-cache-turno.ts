import { revalidatePath, revalidateTag } from "next/cache";

export const TAG_VENTAS_TURNOS = "admin-dashboard-ventas";

export function revalidarVentasTurnos(): void {
  revalidateTag(TAG_VENTAS_TURNOS);
}

export function revalidarCacheTurno(barberoId: string, fecha: string, userId?: string): void {
  revalidateTag(`turnos-${barberoId}-${fecha}`);
  revalidateTag(`turnos-mes-${barberoId}-${fecha.substring(0, 7)}`);
  revalidateTag("turnos-global");
  if (userId) {
    revalidateTag(`turnos-user-${userId}`);
  }
  revalidatePath("/dashboard");
  revalidatePath("/admin/turno");
  revalidatePath("/admin");
}
