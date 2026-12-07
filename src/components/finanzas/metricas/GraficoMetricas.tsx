"use client";

import dynamic from "next/dynamic";

const Grafico = dynamic(() => import("./RenderGrafico"), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-xl bg-[var(--admin-item)] motion-reduce:animate-none" aria-hidden="true" />,
});

export type PuntoGrafico = { etiqueta: string; a: number; b?: number; href?: string };
export type DatosGrafico = {
  puntos: PuntoGrafico[]; nombreA: string; nombreB?: string; moneda?: string;
  estilo: "linea" | "barras" | "area";
};

export default Grafico;
