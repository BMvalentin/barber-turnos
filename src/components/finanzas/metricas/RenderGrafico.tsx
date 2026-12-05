"use client";

import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useRouter } from "next/navigation";
import type { DatosGrafico } from "./GraficoMetricas";

const colorA = "var(--page-primary-tinta)";
const colorB = "var(--admin-texto-secundario)";

export default function RenderGrafico({ puntos, nombreA, nombreB, moneda, estilo }: DatosGrafico) {
  const router = useRouter();
  const tieneDetalle = puntos.some((punto) => punto.href);
  const formatear = new Intl.NumberFormat("es-AR", moneda
    ? { style: "currency", currency: moneda, currencyDisplay: "code", maximumFractionDigits: 2 }
    : { maximumFractionDigits: 1 });
  const eje = new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 });
  return <div className={`h-64 min-w-0 sm:h-72 ${tieneDetalle ? "cursor-pointer" : ""}`}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={80}>
      <ComposedChart data={puntos} margin={{ top: 12, right: 14, bottom: 0, left: 0 }} accessibilityLayer
        onClick={tieneDetalle ? ({ activeTooltipIndex }) => {
          if (activeTooltipIndex === undefined) return;
          const href = puntos[Number(activeTooltipIndex)]?.href;
          if (href) router.push(href);
        } : undefined}>
        <CartesianGrid stroke="var(--admin-border)" vertical={false} />
        <XAxis dataKey="etiqueta" tickLine={false} minTickGap={28} tick={{ fill: "var(--admin-texto-secundario)", fontSize: 11 }} />
        <YAxis width={56} tickLine={false} tickFormatter={(v: number) => eje.format(v)} tick={{ fill: "var(--admin-texto-secundario)", fontSize: 11 }} />
        <ReferenceLine y={0} stroke="var(--admin-border-fuerte)" />
        <Tooltip formatter={(valor) => formatear.format(Number(valor))} contentStyle={{
          background: "var(--admin-surface)", color: "var(--admin-texto-primario)", borderColor: "var(--admin-border-fuerte)", borderRadius: 10,
        }} />
        {nombreB && <Legend />}
        {estilo === "barras" ? <>
          <Bar dataKey="a" name={nombreA} fill={colorA} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          {nombreB && <Bar dataKey="b" name={nombreB} fill={colorB} opacity={0.65} radius={[3, 3, 0, 0]} isAnimationActive={false} />}
        </> : estilo === "area" ? <Area dataKey="a" name={nombreA} stroke={colorA} fill={colorA} fillOpacity={0.13} strokeWidth={2.5} isAnimationActive={false} /> : <>
          <Line type="linear" dataKey="a" name={nombreA} stroke={colorA} dot={puntos.length === 1} strokeWidth={2.5} isAnimationActive={false} />
          {nombreB && <Line type="linear" dataKey="b" name={nombreB} stroke={colorB} strokeDasharray="5 4" dot={puntos.length === 1} strokeWidth={2} isAnimationActive={false} />}
        </>}
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}
