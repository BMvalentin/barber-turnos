export const ROLES_COMERCIALES = ["USER", "ADMIN", "EMPLEADO"] as const;
export type RolComercial = (typeof ROLES_COMERCIALES)[number];
export type RolUsuario = RolComercial;
export type RolPanel = Extract<RolUsuario, "ADMIN" | "EMPLEADO">;

export function esRolComercial(rol: unknown): rol is RolComercial {
  return ROLES_COMERCIALES.some((rolComercial) => rolComercial === rol);
}

export const ETIQUETAS_ROL: Record<RolUsuario, string> = {
  USER: "Usuario",
  ADMIN: "Administrador",
  EMPLEADO: "Empleado",
};
