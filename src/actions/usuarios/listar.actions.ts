"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import type { Prisma } from "../../../generated/prisma/client";
import type { ActionState } from "@/types/action-state";
import { esRolComercial, ROLES_COMERCIALES, type RolComercial } from "@/types/usuario";

const TAMANO_PAGINA = 20;
const esquemaConsulta = z.object({
  lista: z.enum(["todos", "usuarios", "empleados", "administradores"]).default("todos"),
  busqueda: z.string().trim().max(100).default(""),
  pagina: z.number().int().min(1).max(10_000).default(1),
});

export type ConsultaUsuarios = z.infer<typeof esquemaConsulta>;

export type UsuarioAdministrable = {
  id: string;
  name: string | null;
  email: string;
  telefono: string | null;
  cantidadTurnos: number;
  role: RolComercial;
  barbero: { id: string; nombre: string; email: string | null } | null;
};

export type DatosUsuariosAdministrables = {
  registros: UsuarioAdministrable[];
  contadores: { todos: number; usuarios: number; empleados: number; administradores: number } | null;
  pagina: number;
  totalPaginas: number;
  totalResultados: number;
};

const ROL_POR_LISTA = {
  usuarios: "USER",
  empleados: "EMPLEADO",
  administradores: "ADMIN",
} as const;

export async function listarUsuarios(
  consulta: unknown = {},
  incluirContadores: boolean = true,
): Promise<ActionState<DatosUsuariosAdministrables>> {
  try {
    if (!(await requerirAdmin())) return { success: false, error: "No autorizado" };

    const validacion = esquemaConsulta.safeParse(consulta);
    if (!validacion.success) return { success: false, error: "Consulta de usuarios inválida" };
    if (typeof incluirContadores !== "boolean") return { success: false, error: "Consulta de usuarios inválida" };

    const { lista, busqueda, pagina } = validacion.data;
    const where: Prisma.userWhereInput = {
      esInvitado: false,
      role: lista === "todos" ? { in: [...ROLES_COMERCIALES] } : ROL_POR_LISTA[lista],
      ...(busqueda ? {
        OR: [
          { email: { contains: busqueda } },
          { name: { contains: busqueda } },
          { telefono: { contains: busqueda } },
        ],
      } : {}),
    };

    const consultarPagina = (numeroPagina: number) => prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        telefono: true,
        role: true,
        barbero: { select: { id: true, nombre: true, email: true } },
        _count: { select: { turno: true } },
      },
      orderBy: [{ role: "asc" }, { email: "asc" }, { id: "asc" }],
      skip: (numeroPagina - 1) * TAMANO_PAGINA,
      take: TAMANO_PAGINA,
    });

    const [grupos, totalFiltrado, primeraPagina] = await Promise.all([
      incluirContadores ? prisma.user.groupBy({
        by: ["role"],
        where: { esInvitado: false, role: { in: [...ROLES_COMERCIALES] } },
        _count: { _all: true },
      }) : null,
      incluirContadores && !busqueda ? null : prisma.user.count({ where }),
      pagina === 1 ? consultarPagina(1) : null,
    ]);

    const cantidades = grupos ? {
      usuarios: grupos.find((grupo) => grupo.role === "USER")?._count._all ?? 0,
      empleados: grupos.find((grupo) => grupo.role === "EMPLEADO")?._count._all ?? 0,
      administradores: grupos.find((grupo) => grupo.role === "ADMIN")?._count._all ?? 0,
    } : null;
    const contadores = cantidades && {
      ...cantidades,
      todos: cantidades.usuarios + cantidades.empleados + cantidades.administradores,
    };
    const totalResultados = totalFiltrado ?? contadores?.[lista] ?? 0;
    const totalPaginas = Math.max(1, Math.ceil(totalResultados / TAMANO_PAGINA));
    const paginaActual = Math.min(pagina, totalPaginas);
    const usuarios = primeraPagina ?? await consultarPagina(paginaActual);

    return {
      success: true,
      data: {
        registros: usuarios.flatMap(({ _count, role, ...usuario }) => esRolComercial(role)
          ? [{ ...usuario, role, cantidadTurnos: _count.turno }]
          : []),
        contadores,
        pagina: paginaActual,
        totalPaginas,
        totalResultados,
      },
    };
  } catch (error) {
    console.error("Error al listar usuarios:", error);
    return { success: false, error: "No se pudieron cargar los usuarios" };
  }
}
