"use client";

import { createContext, useContext, type ReactNode } from "react";

type ModulosComerciales = { cobros: boolean; avisos: boolean; movimientos: boolean; liquidaciones: boolean };
const ContextoModulos = createContext<ModulosComerciales>({
  cobros: false, avisos: false, movimientos: false, liquidaciones: false,
});

export function ProveedorModulosComerciales({ modulos, children }: { modulos: ModulosComerciales; children: ReactNode }) {
  return <ContextoModulos.Provider value={modulos}>{children}</ContextoModulos.Provider>;
}

export function useModulosComerciales() {
  return useContext(ContextoModulos);
}
