import { randomUUID } from "node:crypto";
import { z } from "zod";

const argumentos = z.tuple([
  z.enum(["alta", "revocar"]),
  z.string().trim().toLowerCase().max(191).pipe(z.email()),
]);

class OperacionRechazada extends Error {}

async function gestionarAcceso() {
  const entrada = argumentos.safeParse(process.argv.slice(2));
  if (!entrada.success) {
    throw new OperacionRechazada("Uso: tsx prisma/acceso-plataforma.ts <alta|revocar> <correo>");
  }

  const [operacion, email] = entrada.data;
  const { prisma } = await import("../src/lib/prisma");
  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const [identidad] = await tx.$queryRaw<{ operador: string }[]>`SELECT CURRENT_USER() AS operador`;
      if (!identidad?.operador) throw new OperacionRechazada("No se pudo identificar al operador de base de datos.");

      // Las altas, reactivaciones y revocaciones se serializan sobre la cuenta.
      await tx.$queryRaw`SELECT id FROM \`user\` WHERE email = ${email} FOR UPDATE`;
      const existente = await tx.user.findUnique({
        where: { email },
        select: { id: true, role: true, versionAccesoPlataforma: true },
      });
      if (existente && existente.role !== "DESARROLLADOR") {
        throw new OperacionRechazada("Usá un correo dedicado que no esté registrado como cuenta comercial.");
      }

      if (operacion === "revocar") {
        if (!existente?.versionAccesoPlataforma) {
          throw new OperacionRechazada("El acceso de plataforma no está activo.");
        }
        await tx.user.update({
          where: { id: existente.id },
          data: { versionAccesoPlataforma: null, password: null },
        });
        await tx.verificacion_usuario.deleteMany({ where: { userId: existente.id } });
        await tx.auditoria_acceso_plataforma.create({
          data: { usuarioId: existente.id, operador: identidad.operador, accion: "REVOCACION" },
        });
        return { id: existente.id, mensaje: "Acceso revocado" };
      }

      if (existente?.versionAccesoPlataforma) {
        throw new OperacionRechazada("El acceso de plataforma ya está activo.");
      }

      const versionAccesoPlataforma = randomUUID();
      const cuenta = existente
        ? await tx.user.update({
            where: { id: existente.id },
            data: { versionAccesoPlataforma, password: null, verificaciones: { deleteMany: {} } },
            select: { id: true },
          })
        : await tx.user.create({
            data: { email, role: "DESARROLLADOR", versionAccesoPlataforma },
            select: { id: true },
          });

      await tx.auditoria_acceso_plataforma.create({
        data: {
          usuarioId: cuenta.id,
          operador: identidad.operador,
          accion: existente ? "REACTIVACION" : "ALTA",
        },
      });
      return { id: cuenta.id, mensaje: "Acceso habilitado. Solicitá la contraseña desde la recuperación de cuenta." };
    });
    console.log(`${resultado.mensaje} ID de cuenta ${resultado.id}`);
  } finally {
    await prisma.$disconnect();
  }
}

void gestionarAcceso().catch((error: unknown) => {
  console.error(error instanceof OperacionRechazada ? error.message : "No se pudo gestionar el acceso de plataforma.");
  process.exitCode = 1;
});
