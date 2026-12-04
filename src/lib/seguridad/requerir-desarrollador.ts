import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { obtenerSesionAutenticada } from "./requerir-sesion";

export const requerirDesarrollador = cache(async () => {
  const sesion = await obtenerSesionAutenticada();
  if (sesion?.user.role !== "DESARROLLADOR" || !sesion.user.versionAccesoPlataforma) return null;

  const usuario = await prisma.user.findUnique({
    where: { id: sesion.user.id },
    select: { role: true, versionAccesoPlataforma: true },
  });

  return usuario?.role === "DESARROLLADOR" &&
    usuario.versionAccesoPlataforma === sesion.user.versionAccesoPlataforma ? sesion : null;
});
