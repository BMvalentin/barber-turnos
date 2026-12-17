import { cachearConsulta } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import {
  filtrarPerfilesDelEquipo,
  filtroBarberoDelEquipo,
  seleccionarActividadProfesional,
} from "@/lib/barberos/filtros-perfiles";

const obtenerBarberosSelectorCacheados = cachearConsulta(
  (barberoPropioId: string | null) =>
    prisma.barbero.findMany({
      where: {
        ...filtroBarberoDelEquipo,
        ...(barberoPropioId
          ? { OR: [{ estado: true }, { id: barberoPropioId }] }
          : { estado: true }),
      },
      select: { id: true, nombre: true, ...seleccionarActividadProfesional },
      orderBy: { nombre: "asc" },
    }),
  ["barberos-selector-excepciones-v4"],
  { tags: ["barberos"], revalidate: 300 },
);

export async function obtenerBarberosParaSelector(barberoPropioId?: string | null) {
  const perfiles = await obtenerBarberosSelectorCacheados(barberoPropioId ?? null);
  return filtrarPerfilesDelEquipo(perfiles, barberoPropioId);
}
