# Arquitectura modular de Barber Web

> Este documento conserva el diseño anterior como referencia histórica. Consultá [Despliegue del sistema completo](despliegue-sistema-completo.md) para el comportamiento y los pasos vigentes.

Cada instalación conserva un comercio, un despliegue y su base de datos. El Núcleo proporciona autenticación y recuperación de cuenta, roles, perfiles, administración de empleados y usuarios, configuración general e Inicio.

| Módulo | Dependencia obligatoria | Pantallas y comportamiento |
| --- | --- | --- |
| Agenda interna | Núcleo | `/admin/turno`, servicios, horarios, excepciones y cobro manual. Al apagar, se bloquean las altas y reprogramaciones. `/admin/turno/pendientes` mantiene la resolución de turnos existentes. |
| Reservas online | Agenda | Home pública, registro, reserva, panel de clientes y configuración de apariencia. Al apagar, la Home lleva a `/login`, se bloquean altas públicas y el cliente conserva el acceso a sus compromisos previos. |
| Cobros online | Agenda | `/admin/config/medios-pago` y acceso privado `/pago/turno/[id]`. Al apagar, se bloquean nuevos checkouts e instrucciones de transferencia. Se conservan las credenciales, los webhooks, las acreditaciones, las devoluciones y la confirmación de transferencias iniciadas. Si Reservas exige seña, el cambio debe resolver primero esa política. |
| Notificaciones de turnos | Agenda | `/admin/config/notificaciones`. Se configuran los avisos por evento, canal y destinatario disponible. Al apagar, se pausan recordatorios, avisos opcionales y altas push. Continúan la baja de suscripciones y los correos imprescindibles de cancelación. Seguridad y recuperación pertenecen al Núcleo. |
| Movimientos | Núcleo | Caja en `/admin/movimientos`. Apertura con efectivo inicial en ARS, movimientos de la caja abierta y cierre con efectivo esperado y neto registrado por transferencias y otros medios. Al apagar, se bloquean las aperturas y los asientos nuevos. Se puede cerrar una caja previa y consultar el historial. |
| Liquidaciones y pagos a empleados | Núcleo | `/admin/liquidaciones`, ficha por empleado y `/admin/mis-liquidaciones`. Condiciones económicas, emisión, pagos parciales o totales, adelantos e historial personal. Al apagar, se bloquean emisiones y adelantos nuevos y se pueden saldar o corregir obligaciones previas. |

Las integraciones se administran en `/admin/config/integraciones-financieras`. Agenda aporta cobros acreditados y comisiones por servicios completados y cobrados. Liquidaciones aporta salidas por pagos y adelantos. Un adelanto aplicado no produce otro egreso. Los catálogos financieros se comparten sin depender de Mercado Pago ni de Agenda. Los ingresos automáticos de Mercado Pago se muestran en bruto. La comisión del proveedor se guarda por separado cuando la API informa el cargo del cobrador. Las operaciones verificadas durante una pausa requieren una selección y confirmación explícitas para contabilizarse.

## Datos y decisiones operativas

- Los importes financieros se guardan en centavos enteros. Movimientos tiene balances independientes en ARS, USD y EUR. Liquidaciones y los cobros automáticos operan en ARS. Los balances de Movimientos representan solo sus registros.
- El cierre se conserva por moneda. Las operaciones automáticas quedan pendientes de conciliación si falta una caja abierta o si el medio del cobro debe confirmarse. El saldo inicial solo se suma al efectivo en ARS.
- La liquidación se emite como obligación pendiente. Los importes y porcentajes se congelan. Un adelanto se aplica entero y una sola vez. Para corregir una obligación que ya tiene un adelanto aplicado, se conserva el original y se registra un ajuste en un período posterior. La anulación de un pago mal registrado no ordena una devolución bancaria.
- Las comisiones automáticas parten de turnos nuevos. Una devolución o cancelación genera un ajuste auditable. Para un pago antiguo sin evidencia financiera verificada, se usa el proveedor y el historial del comercio para documentar cualquier ajuste manual.
- La configuración se comparte dentro de cada solicitud y las escrituras sensibles comprueban el estado vigente dentro de su transacción. Los cambios del panel usan revisión y auditoría. Las pantallas financieras paginan el historial y los indicadores de Inicio se consultan cuando el módulo y el permiso corresponden.
- El administrador gestiona los datos comerciales. Los empleados consultan sus propias liquidaciones mediante el perfil autenticado. El rol DESARROLLADOR administra los interruptores en `/plataforma/modulos`. Las cuentas de plataforma se excluyen de listados comerciales y se verifican contra la versión vigente de acceso, incluida la revocación.

### Migraciones nuevas

| Migración | Contenido |
| --- | --- |
| `20261203120000_acceso_plataforma` | Rol, versión de acceso y auditoría de cuentas de plataforma. |
| `20261203130000_infraestructura_modular` | Configuración y auditoría modular. Conserva Agenda, Reservas, Cobros y Notificaciones encendidos para instalaciones existentes. Los módulos financieros arrancan apagados. |
| `20261203140000_ajustes_notificaciones_turnos` | Preferencias por canal y evento. |
| `20261203150000_movimientos` | Movimientos, categorías y medios financieros con catálogo inicial. |
| `20261203160000_liquidaciones_empleados` | Condiciones de pago, liquidaciones, pagos y adelantos. |
| `20261203170000_integraciones_financieras` | Interruptores de integración, evidencia de operaciones, comisiones por turno y auditoría de anulaciones. Las integraciones arrancan apagadas. |
| `20261203180000_compatibilidad_esquema_historico` | Incorpora columnas, tablas e índices históricos ausentes en la cadena de migraciones y corrige la grafía de miércoles preservando las filas. Si faltaba la columna de estado de pago, no deduce acreditaciones de turnos antiguos. |
| `20261204120000_caja_movimientos` | Agrega aperturas y cierres, vincula los movimientos nuevos y clasifica el efectivo. Los movimientos anteriores siguen disponibles en el historial. |

## Preparación del despliegue

1. Identificá la base de datos, el comercio y las credenciales de la ventana de mantenimiento. Tomá y verificá un respaldo restaurable. Ensayá primero sobre una restauración aislada con datos representativos de la instalación y el mismo motor que el destino.
2. En esa restauración, comprobá `npx --no-install prisma migrate status` y revisá el historial aplicado. Ejecutá `npx --no-install prisma migrate deploy`. Compará el esquema contra `prisma/schema.prisma` con `npx --no-install prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`. Si muestra diferencias inesperadas, revisalas antes de aplicar nada al destino.
3. Repetí la migración en el destino solo durante una ventana autorizada. Separá migración, generación de Prisma y construcción de Next.js en pasos controlables. El script `npm run build` ejecuta migraciones. Para una construcción separada, usá `npx --no-install prisma generate` y `npx --no-install next build` con el entorno autorizado. El build puede consultar servicios o datos desde las rutas que se rendericen.
4. Publicá el código de la misma versión después de que las migraciones finalicen. Registrá versión, base, migraciones y hora. Ante un fallo, detené el despliegue y verificá el estado de aplicación de cada migración. Las tablas nuevas deben conservarse durante una reversión de código. Si corresponde restaurar datos, usá el respaldo verificado bajo el procedimiento operativo del comercio.

### Aprovisionar y revocar el acceso de plataforma

Ejecutá el comando desde el entorno autorizado, con credenciales de operador de base de datos identificables. El correo debe ser dedicado al rol.

```text
npx --no-install tsx prisma/acceso-plataforma.ts alta plataforma@ejemplo.com
npx --no-install tsx prisma/acceso-plataforma.ts revocar plataforma@ejemplo.com
```

Después del alta, usá el flujo de recuperación para establecer la contraseña desde el buzón dedicado. Verificá acceso a Módulos y auditabilidad del alta. Al revocar, verificá que una sesión abierta pierda acceso. Una reactivación usa el mismo comando de alta y una nueva versión de acceso. No se elevan cuentas comerciales a DESARROLLADOR.

### Checklist de la ventana de producción

- [ ] Estado de migraciones correcto, respaldo disponible y datos representativos conservados.
- [ ] Login por credenciales, Google si aplica, recuperación y navegación por rol.
- [ ] Alguien con rol DESARROLLADOR puede guardar un cambio compatible y consultar su historial. El administrador comercial carece de ese permiso y no ve la cuenta de plataforma.
- [ ] Los flujos previos del comercio siguen disponibles. Los módulos e integraciones financieros permanecen apagados al iniciar.
- [ ] Confirmar reserva y turno manual, transferencia pendiente, webhook firmado, devolución autorizada y recordatorio con los proveedores configurados. Usar sandbox o datos de prueba apropiados para el entorno.
- [ ] Al habilitar finanzas, revisar filtros, saldos, un pago parcial y titularidad por empleado. Verificar la conciliación con un registro conocido antes de activar la contabilización automática.
- [ ] Comprobar rutas críticas en móvil y escritorio, registros de error, uso de la base y atención de operaciones pendientes después de cada cambio de módulo.
