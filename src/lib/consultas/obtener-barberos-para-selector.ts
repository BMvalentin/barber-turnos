import { cachearConsulta } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import {
  filtrarPerfilesDelEquipo,
  filtroBarberoDelEquipo,
  seleccionarActividadProfesional,
} from "@/lib/barberos/filtros-perfiles";

const obtenerBarberosSelectorCacheados = cachearConsulta(
  () =>
    prisma.barbero.findMany({
      where: { ...filtroBarberoDelEquipo, estado: true },
      select: { id: true, nombre: true, ...seleccionarActividadProfesional },
      orderBy: { nombre: "asc" },
    }),
  ["barberos-selector-excepciones-v3"],
  { tags: ["barberos"], revalidate: 300 },
);

export async function obtenerBarberosParaSelector(barberoPropioId?: string | null) {
  const perfiles = await obtenerBarberosSelectorCacheados();
  return filtrarPerfilesDelEquipo(perfiles, barberoPropioId);
}
