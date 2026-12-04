"use server";

import { ModuloNoDisponibleError, requerirModulo } from "@/lib/modulos/consultas";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revalidatePath, revalidateTag } from "next/cache";
import { exigirAdmin } from "@/lib/seguridad/exigir-admin";
import { esColorHexValido } from "@/lib/contraste/es-color-hex-valido";
import type { PageConfigData } from "@/types/page-config";
import { COLORES_TEMA_POR_DEFECTO } from "@/lib/contraste/colores-tema-por-defecto";

const esquemaColor = z
  .string()
  .refine(esColorHexValido, "Formato de color inválido. Usá #RRGGBB (ej.: #d97706).");

async function updatePageConfigBase(
  data: PageConfigData
): Promise<{ success: boolean; error?: string }> {
  try {
    if (data.primaryColor !== undefined && !esquemaColor.safeParse(data.primaryColor).success)
      return { success: false, error: "Formato de color inválido. Usá #RRGGBB (ej.: #d97706)." };
    if (data.secondaryColor !== undefined && !esquemaColor.safeParse(data.secondaryColor).success)
      return { success: false, error: "Formato de color inválido. Usá #RRGGBB (ej.: #d97706)." };
    if (data.bgColor !== undefined && !esquemaColor.safeParse(data.bgColor).success)
      return { success: false, error: "Formato de color inválido. Usá #RRGGBB (ej.: #d97706)." };
    if (data.transferenciaActiva !== undefined && typeof data.transferenciaActiva !== "boolean")
      return { success: false, error: "El estado de la transferencia no es válido." };
    if (data.mostrarAvisoSeniaPendiente !== undefined && typeof data.mostrarAvisoSeniaPendiente !== "boolean")
      return { success: false, error: "El estado del aviso de seña pendiente no es válido." };

    const cleanWhatsapp = data.whatsapp ? data.whatsapp.replace(/\D/g, "") : undefined;
    const camposPublicos = [data.description, data.slogan, data.favicon, data.backgroundImage, data.primaryColor, data.secondaryColor, data.bgColor, data.mapsUrl, data.address];
    const opciones = {
      where: { id: 1 },
      update: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.slogan !== undefined && { slogan: data.slogan }),
        ...(data.logo !== undefined && { logo: data.logo }),
        ...(data.favicon !== undefined && { favicon: data.favicon }),
        ...(data.backgroundImage !== undefined && { backgroundImage: data.backgroundImage }),
        ...(data.primaryColor !== undefined && { primaryColor: data.primaryColor }),
        ...(data.secondaryColor !== undefined && { secondaryColor: data.secondaryColor }),
        ...(data.bgColor !== undefined && { bgColor: data.bgColor }),
        ...(data.mapsUrl !== undefined && { mapsUrl: data.mapsUrl }),
        ...(data.address !== undefined && { address: data.address }),
        ...(cleanWhatsapp !== undefined && { whatsapp: cleanWhatsapp }),
        ...(data.transferenciaTitular !== undefined && {
          transferenciaTitular: data.transferenciaTitular,
        }),
        ...(data.transferenciaCuit !== undefined && {
          transferenciaCuit: data.transferenciaCuit,
        }),
        ...(data.transferenciaAlias !== undefined && {
          transferenciaAlias: data.transferenciaAlias,
        }),
        ...(data.transferenciaCbu !== undefined && {
          transferenciaCbu: data.transferenciaCbu,
        }),
        ...(data.transferenciaBanco !== undefined && {
          transferenciaBanco: data.transferenciaBanco,
        }),
        ...(data.transferenciaActiva !== undefined && {
          transferenciaActiva: data.transferenciaActiva,
        }),
        ...(data.mostrarAvisoSeniaPendiente !== undefined && {
          mostrarAvisoSeniaPendiente: data.mostrarAvisoSeniaPendiente,
        }),
      },
      create: {
        id: 1,
        name: data.name || "Mi Barbería",
        description: data.description || "",
        slogan: data.slogan || "",
        logo: data.logo || "",
        favicon: data.favicon || "",
        backgroundImage: data.backgroundImage || "",
        primaryColor: data.primaryColor || COLORES_TEMA_POR_DEFECTO.primario,
        secondaryColor: data.secondaryColor || COLORES_TEMA_POR_DEFECTO.secundario,
        bgColor: data.bgColor || COLORES_TEMA_POR_DEFECTO.fondo,
        whatsapp: cleanWhatsapp || "",
        mapsUrl: data.mapsUrl || "",
        address: data.address || "",
        transferenciaTitular: data.transferenciaTitular || "",
        transferenciaCuit: data.transferenciaCuit || "",
        transferenciaAlias: data.transferenciaAlias || "",
        transferenciaCbu: data.transferenciaCbu || "",
        transferenciaBanco: data.transferenciaBanco || "",
        transferenciaActiva: data.transferenciaActiva ?? true,
        mostrarAvisoSeniaPendiente: data.mostrarAvisoSeniaPendiente ?? true,
      },
    };
    const modificaSitio = camposPublicos.some((campo) => campo !== undefined);
    const modificaCobros = Object.keys(data).some((campo) => campo.startsWith("transferencia") || campo === "mostrarAvisoSeniaPendiente");
    if (modificaSitio || modificaCobros) {
      await prisma.$transaction(async (tx) => {
        if (modificaSitio) await requerirModulo("RESERVAS_ONLINE", tx);
        if (modificaCobros) await requerirModulo("COBROS_ONLINE", tx);
        await tx.pageConfig.upsert(opciones);
      });
    } else {
      await prisma.pageConfig.upsert(opciones);
    }

    revalidateTag("page-config");
    revalidatePath("/admin/config");
    revalidatePath("/", "layout");

    return { success: true };
  } catch (error) {
    if (error instanceof ModuloNoDisponibleError) return { success: false, error: error.message };
    console.error("Error al actualizar la configuración:", error);
    return { success: false, error: "No se pudo actualizar la configuración." };
  }
}

export const updatePageConfig = exigirAdmin(updatePageConfigBase);
