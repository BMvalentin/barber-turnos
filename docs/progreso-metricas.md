# Progreso de Finanzas → Métricas

> El panel forma parte del sistema completo y está disponible para administradores. Las referencias a módulos en las verificaciones siguientes describen la etapa anterior.

- Alcance implementado en el entorno de trabajo. Las seis pestañas comparten filtros y agregaciones. Se preservan Caja, Integración financiera y el esquema actual.
- Las consultas separan los registros efectivos de Caja, las cohortes de Agenda y el dinero emitido, pagado o pendiente en Liquidaciones. La atribución exige un evento vinculado y el ticket exige completar el servicio y acreditar el importe completo al corte.
- Recharts se carga en el cliente. CSV y Excel reutilizan el resultado validado del servidor. Las proyecciones usan días calendario y requieren al menos siete días transcurridos y tres con movimientos.
- La suite del proyecto pasó 245 pruebas. Cinco pruebas de integración con datos ficticios en MariaDB validaron Caja, historial sin cierre asociado, monedas, reversión, señas y saldos, permisos, combinaciones de módulos y descarga CSV/XLSX. En TiDB se verificó el cambio de domingo a lunes en Buenos Aires con dos fechas sintéticas, mediante una consulta de solo lectura sin acceso a tablas del comercio.

## Rendimiento de consultas

Tres repeticiones locales con el mismo conjunto de datos ficticios en MariaDB. Los bytes corresponden al resultado agregado serializado en el servidor.

| Vista | Consultas | Mediana | Bytes |
|---|---:|---:|---:|
| Resumen, 30 días | 10 | 11 ms | 13.956 |
| Resumen, filtro por medio | 10 | 10 ms | 13.959 |
| Servicios y clientes | 6 | 11 ms | 2.728 |
| Empleados | 6 | 7 ms | 2.683 |
| Resumen, 12 meses | 10 | 12 ms | 95.589 |

El ticket usa servicios completados con cobro total comprobado al corte, dividido por la cantidad de esos servicios. Los cobros atribuibles toman la fecha del movimiento vinculado y las cohortes de Agenda toman la fecha del turno. La atribución y Liquidaciones se expresan en ARS. El saldo pendiente es una fotografía vigente. La demanda cuenta reservas registradas y las visitas de invitados se excluyen de la identificación de clientes.

## Navegador

En Edge local con Next.js en desarrollo se comprobó la navegación, el último destino tras dos cambios rápidos, las tablas alternativas a los gráficos y la ausencia de desborde horizontal a 1440 y 390 píxeles. Las capturas usan una cuenta y movimientos ficticios y la fuente de sistema en el entorno aislado. Los tiempos de desarrollo incluyen el trabajo de Next.js y no permiten estimar tiempos de producción.

| Operación | Tiempo | Documento transferido | JavaScript transferido |
|---|---:|---:|---:|
| Resumen del mes con la ruta compilada | 1.835 ms | 86.795 B | 1.452.676 B |
| Aplicar el filtro de 30 días | 2.906 ms | 122.272 B | 1.452.676 B |
| Cambiar a Resultados | 924 ms | — | — |
| Resumen de 12 meses | 2.409 ms | 92.925 B | 1.452.676 B |

La referencia de Caja en el mismo navegador transfirió 1.040.990 B de JavaScript. Las descargas autenticadas respondieron HTTP 200 y pesaron 4.743 B (CSV) y 14.144 B (Excel).

## Puesta en producción

1. Instalar las dependencias con `npm ci` en el entorno de despliegue.
2. Confirmar que la base ya tiene las migraciones aplicables de Caja y de la infraestructura modular. Métricas no agrega migraciones.
3. Ejecutar el flujo de despliegue habitual con `DATABASE_URL` validada. El script `npm run build` ejecuta `prisma migrate deploy` antes de compilar.
4. Verificar el ingreso de un administrador con Movimientos habilitado, la coincidencia con Caja para un período y moneda y la descarga con esos mismos filtros.
