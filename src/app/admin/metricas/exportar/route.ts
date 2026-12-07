import { NextRequest } from "next/server";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { leerFiltrosMetricas } from "@/lib/metricas/periodos";
import { obtenerMetricas, opcionesMetricas } from "@/lib/metricas/dashboard";
import { armarInforme, centavosDecimales, generarCsv, type DatoExportado } from "@/lib/metricas/exportar";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!(await requerirAdmin())) return new Response("No autorizado.", { status: 403, headers });
  const formato = request.nextUrl.searchParams.get("formato");
  if (formato !== "csv" && formato !== "excel") return new Response("Formato inválido.", { status: 400, headers });

  try {
    const filtros = leerFiltrosMetricas(Object.fromEntries(request.nextUrl.searchParams));
    const [datos, opciones] = await Promise.all([obtenerMetricas(filtros, false), opcionesMetricas()]);
    const nombre = `metricas-${filtros.vista}-${filtros.rango.hasta}`;
    const hojas = armarInforme(datos, filtros, opciones);
    if (formato === "csv") return new Response(generarCsv(hojas), { headers: {
      ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nombre}.csv"`,
    } });

    const { default: escribir } = await import("write-excel-file/node");
    const celda = (valor: DatoExportado) => {
      if (typeof valor !== "bigint") return valor;
      if (valor > BigInt(999999999999999) || valor < -BigInt(999999999999999)) return centavosDecimales(valor);
      return { value: Number(valor) / 100, type: Number, format: "#,##0.00" };
    };
    const contenido = await escribir(hojas.map((hoja) => ({
      sheet: hoja.nombre,
      data: [hoja.encabezado, ...hoja.filas.map((fila) => fila.map(celda))],
      stickyRowsCount: 1,
    }))).toBuffer();
    return new Response(Uint8Array.from(contenido), { headers: {
      ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}.xlsx"`,
    } });
  } catch {
    return new Response("No se pudo generar el informe.", { status: 503, headers });
  }
}
