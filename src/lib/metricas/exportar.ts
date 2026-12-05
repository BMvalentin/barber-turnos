import type { DatosMetricas, OpcionesMetricas } from "./dashboard";
import type { FiltrosMetricas } from "./periodos";
import { dividir, porcentajeTexto } from "./dinero";
import { DIAS, generarHallazgos } from "./hallazgos";
import { evolucionEquipo, resumirEquipo } from "./resumen-equipo";

export type DatoExportado = string | number | bigint | null;
export type HojaMetricas = { nombre: string; encabezado: string[]; filas: DatoExportado[][] };

export function armarInforme(datos: DatosMetricas, filtros: FiltrosMetricas, opciones: OpcionesMetricas): HojaMetricas[] {
  const hojas: HojaMetricas[] = [{
    nombre: "Filtros", encabezado: ["Campo", "Valor"], filas: [
      ["Pestaña", filtros.vista], ["Desde", filtros.rango.desde], ["Hasta", filtros.rango.hasta],
      ["Moneda de Caja", filtros.moneda], ["Zona horaria", "America/Argentina/Buenos_Aires"],
      ["Comparable desde", filtros.comparable.desde], ["Comparable hasta", filtros.comparable.hasta],
      ["Anterior desde", filtros.previo?.desde ?? null], ["Anterior hasta", filtros.previo?.hasta ?? null],
      ["Categoría", opciones.categorias.find((o) => o.id === filtros.categoria)?.nombre ?? filtros.categoria ?? null],
      ["Medio", opciones.medios.find((o) => o.id === filtros.medio)?.nombre ?? filtros.medio ?? null],
      ["Origen", filtros.origen ?? null], ["Tipo", filtros.tipo ?? null],
      ["Empleado", opciones.empleados.find((o) => o.id === filtros.empleado)?.nombre ?? filtros.empleado ?? null],
      ["Servicio", opciones.servicios.find((o) => o.id === filtros.servicio)?.nombre ?? filtros.servicio ?? null],
    ],
  }];
  const fin = datos.finanzas;
  if (fin) {
    const { actual, anterior } = fin;
    const metricas = (tipo: "INGRESO" | "EGRESO", t: typeof actual) => [
      t.tipos[tipo].total, t.tipos[tipo].cantidad, dividir(t.tipos[tipo].total, t.dias),
      dividir(t.tipos[tipo].total, t.tipos[tipo].activos), dividir(t.tipos[tipo].total, t.tipos[tipo].cantidad),
      t.tipos[tipo].cantidad ? t.tipos[tipo].maximo : null, t.tipos[tipo].mejor?.fecha ?? null, t.tipos[tipo].mejor?.importe ?? null,
    ];
    const financiero = {
      nombre: "Resumen financiero", encabezado: ["Indicador", "Período seleccionado", "Tramo comparable", "Período anterior"],
      filas: (["INGRESO", "EGRESO"] as const).flatMap((tipo) => {
        if (filtros.tipo && filtros.tipo !== tipo) return [];
        const nombre = tipo === "INGRESO" ? "Ingresos" : "Egresos";
        const etiquetas = ["Total", "Operaciones", "Promedio diario", "Promedio por día activo", "Importe promedio", "Mayor importe", "Día de mayor importe", "Total del día de mayor importe"];
        const [a, c, b] = [metricas(tipo, actual), metricas(tipo, fin.actualComparable), anterior ? metricas(tipo, anterior) : []];
        return etiquetas.map((etiqueta, i) => [`${nombre} · ${etiqueta}`, a[i], anterior ? c[i] : null, b[i] ?? null]);
      }) as DatoExportado[][],
    };
    financiero.filas.push(
      ["Resultado neto de caja", actual.neto, anterior ? fin.actualComparable.neto : null, anterior?.neto ?? null],
      ["Margen de caja", porcentajeTexto(actual.margen), porcentajeTexto(fin.actualComparable.margen), porcentajeTexto(anterior?.margen ?? null)],
      ["Días positivos", actual.positivos, fin.actualComparable.positivos, anterior?.positivos ?? null],
      ["Días negativos", actual.negativos, fin.actualComparable.negativos, anterior?.negativos ?? null],
    );
    if (fin.proyeccion) financiero.filas.push(
      ["Ingresos estimados al cierre", fin.proyeccion.ingresos], ["Egresos estimados al cierre", fin.proyeccion.egresos], ["Resultado estimado al cierre", fin.proyeccion.neto],
    );
    hojas.push(financiero);
    for (const [nombre, serie] of [["Evolución", fin.evolucion], ["Comparación mensual", fin.mensual]] as const) {
      hojas.push({
        nombre, encabezado: ["Fecha", "Ingresos", "Egresos", "Resultado neto", "Acumulado"],
        filas: serie.map((x) => [x.fecha, x.ingresos, x.egresos, x.neto, x.acumulado]),
      });
    }
    for (const [nombre, filas] of [["Categorías", fin.categorias], ["Medios de pago", fin.medios], ["Origen", fin.origen]] as const) if (filas.length) {
      hojas.push({ nombre, encabezado: ["Nombre", "Tipo", "Importe", "Operaciones"], filas: filas.map((x) => [x.nombre, x.tipo, x.importe, x.operaciones]) });
    }
    if (fin.categoriasPrevias.length || fin.ajustes.length) {
      if (fin.categoriasPrevias.length) hojas.push({
        nombre: "Categorías comparadas", encabezado: ["Tramo", "Categoría", "Tipo", "Importe", "Operaciones"],
        filas: [...fin.categoriasComparables.map((x) => ["Actual", x.nombre, x.tipo, x.importe, x.operaciones]),
          ...fin.categoriasPrevias.map((x) => ["Anterior", x.nombre, x.tipo, x.importe, x.operaciones])],
      });
      if (fin.ajustes.length) hojas.push({ nombre: "Devoluciones y ajustes", encabezado: ["Clase", "Importe", "Operaciones"], filas: fin.ajustes.map((x) => [x.nombre, x.importe, x.operaciones]) });
    }
  }
  const agenda = datos.agenda;
  if (agenda) {
    hojas.push(
      { nombre: "Agenda y clientes", encabezado: ["Indicador", "Valor"], filas: [
        ["Turnos", agenda.turnos], ["Servicios realizados", agenda.completados], ["Cancelados", agenda.cancelados],
        ["Tasa de cancelación", porcentajeTexto(agenda.tasa)], ["Nuevos", agenda.clientes.nuevos],
        ["Recurrentes", agenda.clientes.recurrentes], ["Frecuencia", agenda.clientes.frecuencia], ["Visitas sin identidad", agenda.clientes.visitasSinIdentificar],
      ] },
      { nombre: "Demanda por hora", encabezado: ["Día", ...Array.from({ length: 24 }, (_, h) => `${h}:00`)], filas: agenda.mapa.map((x, d) => [DIAS[d], ...x]) },
      { nombre: "Evolución de Agenda", encabezado: ["Mes", "Turnos", "Realizados", "Clientes"], filas: agenda.meses.map((x) => [x.mes, x.turnos, x.completados, x.clientes]) },
      { nombre: "Servicios", encabezado: ["Servicio", "Turnos", "Realizados"], filas: [
        ...agenda.servicios.map((x) => [x.nombre, x.turnos, x.completados]),
        ...agenda.sinDemanda.map((nombre) => [nombre, 0, 0]),
      ] },
    );
  }
  if (datos.atribucion) {
    hojas.push({ nombre: "Cobros atribuidos", encabezado: ["Grupo", "Nombre", "Cobrado ARS", "Neto ARS", "Clientes", "Neto clientes ARS", "Turnos con vínculo", "Servicios", "Servicios con vínculo", "Totalmente cobrados", "Ticket ARS"],
      filas: datos.atribucion.grupos.filter((x) => x.grupo === "total" || (filtros.vista === "servicios" && x.grupo === "servicio") || (filtros.vista === "empleados" && x.grupo === "empleado")).map((x) => [
        x.grupo, x.grupo === "total" ? "Total" : (x.grupo === "servicio" ? opciones.servicios : opciones.empleados).find((o) => o.id === x.id)?.nombre ?? "Histórico",
        x.vinculados ? x.cobrado : null, x.vinculados ? x.neto : null, x.clientes, x.clientes ? x.ingresoClientes : null, x.vinculados, x.cohorte, x.cubiertos, x.tickets, x.ticket,
      ]),
    });
  }
  if (datos.nomina) {
    const { totales, cantidades } = datos.nomina;
    hojas.push({ nombre: "Liquidaciones", encabezado: ["Indicador", "ARS", "Operaciones"], filas: [
      ["Emitido", totales.emitido, cantidades.emitido], ["Pagado", totales.pagado, cantidades.pagado],
      ["Adelantos", totales.adelanto, cantidades.adelanto], ["Comisiones incorporadas", totales.comision, cantidades.comision],
      ["Saldo vigente hoy", totales.pendiente, cantidades.pendiente],
    ] });
  }
  if (filtros.vista === "empleados") {
    const conAgenda = Boolean(datos.rendimiento);
    const conNomina = Boolean(datos.nomina);
    hojas.push({
      nombre: "Empleados", encabezado: ["Profesional", ...(conAgenda ? ["Servicios", "Más realizados", "Cobrado ARS", "Participación", "Ticket ARS"] : []),
        ...(conNomina ? ["Emitido ARS", "Pagos ARS", "Adelantos ARS", "Comisiones ARS", "Pendiente hoy ARS"] : [])],
      filas: resumirEquipo(datos, opciones).map((x) => [x.nombre,
        ...(conAgenda ? [x.completados, x.preferidos.map((v) => `${v.servicio} (${v.completados})`).join(", "), x.vinculados ? x.cobrado : null, porcentajeTexto(x.participacion), x.ticket] : []),
        ...(conNomina ? [x.emitido, x.pagado, x.adelanto, x.comision, x.pendiente] : []),
      ]),
    });
    hojas.push({
      nombre: "Evolución del equipo", encabezado: ["Mes", ...(conAgenda ? ["Servicios"] : []), ...(conNomina ? ["Pagos ARS", "Adelantos ARS"] : [])],
      filas: evolucionEquipo(datos).map((x) => [x.mes, ...(conAgenda ? [x.servicios] : []), ...(conNomina ? [x.pagos, x.adelantos] : [])]),
    });
    if (datos.cobrosMensuales.length) hojas.push({
      nombre: "Cobros del equipo por mes", encabezado: ["Mes", "Cobrado ARS", "Neto ARS"],
      filas: datos.cobrosMensuales.map((x) => [x.mes, x.ingreso, x.neto]),
    });
  }
  const hallazgos = generarHallazgos(datos, filtros, opciones);
  if (hallazgos.length) hojas.push({ nombre: "Análisis", encabezado: ["Hallazgo"], filas: hallazgos.map((x) => [x]) });
  return hojas;
}

export function centavosDecimales(valor: bigint) {
  const absoluto = (valor < BigInt(0) ? -valor : valor).toString().padStart(3, "0");
  return `${valor < BigInt(0) ? "-" : ""}${absoluto.slice(0, -2)},${absoluto.slice(-2)}`;
}

function campoCsv(valor: DatoExportado) {
  if (valor === null) return "";
  const texto = typeof valor === "bigint" ? centavosDecimales(valor)
    : typeof valor === "number" ? String(valor).replace(".", ",")
    : (/^[\s\uFEFF]*[=+\-@]/.test(valor) || /^[\t\r\n]/.test(valor) ? "'" + valor : valor);
  return `"${texto.replaceAll('"', '""')}"`;
}

export function generarCsv(hojas: HojaMetricas[]) {
  return "\uFEFF" + hojas.map((hoja) => [campoCsv(hoja.nombre), hoja.encabezado.map(campoCsv).join(";"),
    ...hoja.filas.map((fila) => fila.map(campoCsv).join(";"))].join("\r\n")).join("\r\n\r\n");
}
