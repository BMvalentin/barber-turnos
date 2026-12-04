import { cachearConsulta } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../generated/prisma/client";

const obtenerBarberosConRelacionesCacheados = cachearConsulta(
  async (barberoId: string | null, soloEmpleados: boolean, agenda: boolean) => {
    const consulta = {
      where: barberoId ? { id: barberoId } : soloEmpleados ? { usuario: { role: "EMPLEADO" } } : undefined,
      orderBy: { nombre: "asc" },
    } satisfies Prisma.barberoFindManyArgs;
    const usuario = { select: { id: true, email: true } } as const;
    const barberos = agenda
      ? await prisma.barbero.findMany({
          ...consulta,
          include: { usuario, servicios: { include: { servicio: true } }, horarios: { include: { dia: true, margenLaboral: true } } },
        })
      : (await prisma.barbero.findMany({ ...consulta, include: { usuario } }))
          .map((barbero) => ({ ...barbero, servicios: [], horarios: [] }));

    // Decimal no es serializable hacia Client Components: se expone como número.
    return barberos.map((barbero) => ({
      ...barbero,
      porcentajeGanancia: Number(barbero.porcentajeGanancia),
    }));
  },
  ["barberos-con-relaciones-v1"],
  { tags: ["barberos", "servicios", "dias-laborales"], revalidate: 180 },
);

export async function obtenerBarberosConRelaciones(barberoId?: string, soloEmpleados = false, agenda = true) {
  return obtenerBarberosConRelacionesCacheados(barberoId ?? null, soloEmpleados, agenda);
}
