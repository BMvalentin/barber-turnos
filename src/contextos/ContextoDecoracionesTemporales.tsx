"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { DecoracionTemporalProgramada } from "@/lib/decoraciones-temporales/obtener-decoraciones-activas";

interface EstadoDecoracionesTemporales {
  decoraciones: DecoracionTemporalProgramada[];
  pestanaVisible: boolean;
}

const ContextoDecoracionesTemporales = createContext<EstadoDecoracionesTemporales>({
  decoraciones: [],
  pestanaVisible: true,
});

const ESPERA_MAXIMA_MS = 2_147_000_000;

function decoracionesVigentes(decoraciones: DecoracionTemporalProgramada[], ahora: number) {
  return decoraciones.filter((decoracion) => decoracion.iniciaEn <= ahora && decoracion.expiraEn > ahora);
}

export function ProveedorDecoracionesTemporales({
  decoraciones,
  ahoraInicial,
  children,
}: {
  decoraciones: DecoracionTemporalProgramada[];
  ahoraInicial: number;
  children: ReactNode;
}) {
  const [decoracionesActuales, setDecoracionesActuales] = useState(() => decoracionesVigentes(decoraciones, ahoraInicial));
  const [pestanaVisible, setPestanaVisible] = useState(true);

  useEffect(() => {
    setDecoracionesActuales(decoracionesVigentes(decoraciones, Date.now()));
  }, [decoraciones]);

  useEffect(() => {
    if (decoraciones.length === 0) return;

    const siguienteCambio = Math.min(...decoraciones.map((decoracion) => (
      decoracion.iniciaEn > Date.now() ? decoracion.iniciaEn : decoracion.expiraEn
    )));
    const espera = Math.min(Math.max(0, siguienteCambio - Date.now()), ESPERA_MAXIMA_MS);
    const temporizador = window.setTimeout(() => {
      setDecoracionesActuales(decoracionesVigentes(decoraciones, Date.now()));
    }, espera);

    return () => window.clearTimeout(temporizador);
  }, [decoraciones, decoracionesActuales]);

  useEffect(() => {
    if (decoraciones.length === 0) return;

    const actualizarVisibilidad = () => {
      setPestanaVisible(!document.hidden);
      if (!document.hidden) {
        const ahora = Date.now();
        setDecoracionesActuales(decoracionesVigentes(decoraciones, ahora));
      }
    };

    document.addEventListener("visibilitychange", actualizarVisibilidad);
    actualizarVisibilidad();
    return () => document.removeEventListener("visibilitychange", actualizarVisibilidad);
  }, [decoraciones]);

  return (
    <ContextoDecoracionesTemporales.Provider value={{ decoraciones: decoracionesActuales, pestanaVisible }}>
      {children}
    </ContextoDecoracionesTemporales.Provider>
  );
}

export function useDecoracionesTemporales() {
  return useContext(ContextoDecoracionesTemporales);
}
