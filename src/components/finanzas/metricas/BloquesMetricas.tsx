import Link from "next/link";
import { formatearCentavos } from "@/lib/finanzas/moneda";
import { porcentaje, porcentajeTexto } from "@/lib/metricas/dinero";
import Grafico, { type DatosGrafico } from "./GraficoMetricas";

export type Indicador = { nombre: string; valor: string; pie?: string };
export type Columna = { titulo: string; numerica?: boolean };

export function Indicadores({ items }: { items: Indicador[] }) {
  return <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
    {items.map(({ nombre, valor, pie }) => <div key={nombre} className="admin-card min-w-0 space-y-1.5 p-3 sm:p-4">
      <dt className="text-sm font-medium text-[var(--admin-texto-secundario)]">{nombre}</dt>
      <dd className="wrap-anywhere text-lg font-semibold leading-tight tabular-nums sm:text-[1.45rem]">{valor}</dd>
      {pie && <dd className="text-xs text-[var(--admin-texto-secundario)]">{pie}</dd>}
    </div>)}
  </dl>;
}

export function TablaMetricas({ titulo, columnas, filas, vacio = "Sin operaciones para estos filtros." }: {
  titulo: string; columnas: Columna[]; filas: React.ReactNode[][]; vacio?: string;
}) {
  if (!filas.length) return <p className="text-sm text-[var(--admin-texto-secundario)]">{vacio}</p>;
  return <div tabIndex={0} aria-label={titulo} className="max-w-full overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--page-primary)]">
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">{titulo}</caption>
      <thead className="bg-[var(--admin-item)] text-[var(--admin-texto-secundario)]"><tr>
        {columnas.map((c) => <th key={c.titulo} scope="col" className={`px-3 py-2 font-medium ${c.numerica ? "text-right" : "text-left"}`}>{c.titulo}</th>)}
      </tr></thead>
      <tbody>{filas.map((fila, indice) => <tr className="border-b border-[var(--admin-border)]" key={indice}>
        {fila.map((celda, i) => <td key={i} className={`px-3 py-2 ${columnas[i].numerica ? "whitespace-nowrap text-right tabular-nums" : "min-w-24 text-left"}`}>{celda}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function SeccionMetricas({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: React.ReactNode }) {
  return <section className="admin-card min-w-0 space-y-3 p-3.5 sm:p-5">
    <h2 className="text-base font-semibold sm:text-lg">{titulo}</h2>
    {descripcion && <p className="text-sm text-[var(--admin-texto-secundario)]">{descripcion}</p>}
    {children}
  </section>;
}

export function GraficoConDatos({ titulo, descripcion, datos, tabla }: {
  titulo: string; descripcion?: string; datos: DatosGrafico; tabla: React.ReactNode;
}) {
  return <SeccionMetricas titulo={titulo} descripcion={descripcion}>
    {datos.puntos.length > 0 && <Grafico {...datos} />}
    <details className="space-y-2"><summary className="w-fit cursor-pointer text-sm font-medium underline underline-offset-2">Ver valores</summary>{tabla}</details>
  </SeccionMetricas>;
}

export function BarrasRanking({ titulo, moneda, filas, total, href }: {
  titulo: string; moneda?: string; filas: { id: string; nombre: string; importe: bigint }[];
  total?: bigint; href?: (id: string) => string;
}) {
  const mayor = filas.reduce((maximo, fila) => fila.importe > maximo ? fila.importe : maximo, BigInt(0));
  return <SeccionMetricas titulo={titulo}>
    {filas.length ? <ul className="space-y-3">{filas.map((fila) => {
      const ancho = porcentaje(fila.importe, mayor) ?? 0;
      return <li className="space-y-1" key={fila.id}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
          {href ? <Link prefetch={false} href={href(fila.id)} className="min-w-0 break-words font-medium underline underline-offset-2">{fila.nombre}</Link> : <span className="min-w-0 break-words font-medium">{fila.nombre}</span>}
          <span className="ml-auto break-words tabular-nums">{moneda ? formatearCentavos(fila.importe, moneda) : fila.importe.toString()}
            {total !== undefined && ` · ${porcentajeTexto(porcentaje(fila.importe, total))}`}</span>
        </div>
        <div aria-hidden="true" className="h-1.5 rounded-full bg-[var(--admin-item)]">
          <div className="h-full rounded-full bg-[var(--page-primary-tinta)]" style={{ width: `${Math.max(0, ancho)}%` }} />
        </div>
      </li>;
    })}</ul> : <p className="text-sm text-[var(--admin-texto-secundario)]">Sin operaciones para estos filtros.</p>}
  </SeccionMetricas>;
}

export function datoMonetario(valor: bigint | null, moneda: string) {
  return valor === null ? "—" : formatearCentavos(valor, moneda);
}
