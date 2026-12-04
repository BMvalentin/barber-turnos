export const ROLES_COMERCIALES = ["USER", "ADMIN", "EMPLEADO"] as const;
export const ROLES_USUARIO = [...ROLES_COMERCIALES, "DESARROLLADOR"] as const;

export type RolUsuario = (typeof ROLES_USUARIO)[number];
export type RolComercial = (typeof ROLES_COMERCIALES)[number];
export type RolPanel = Extract<RolUsuario, "ADMIN" | "EMPLEADO">;

export function esRolComercial(rol: unknown): rol is RolComercial {
  return ROLES_COMERCIALES.some((rolComercial) => rolComercial === rol);
}

export const ETIQUETAS_ROL: Record<RolUsuario, string> = {
  USER: "Usuario",
  ADMIN: "Administrador",
  EMPLEADO: "Empleado",
  DESARROLLADOR: "Desarrollador",
};
