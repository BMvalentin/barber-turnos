# Despliegue del sistema completo

Agenda, reservas online, cobros, avisos, Caja, Métricas y Liquidaciones están disponibles según el rol de cada usuario. Las configuraciones operativas siguen vigentes. Por ejemplo, el comercio configura sus medios de pago, los avisos que quiere enviar y las integraciones automáticas con Caja.

Los roles con acceso son cliente (`USER`), administrador (`ADMIN`) y empleado (`EMPLEADO`). La migración `20261204180000_retirar_acceso_plataforma` conserva los registros y auditorías de las antiguas cuentas de plataforma y las marca como `CUENTA_RETIRADA`. Este estado interno impide iniciar sesión y queda fuera de las pantallas de administración de usuarios. Si una de esas cuentas conserva un perfil de barbero, el perfil queda inactivo para nuevas reservas y mantiene sus turnos existentes. Una instalación necesita al menos una cuenta comercial con rol `ADMIN` para administrar el comercio.

1. Verificá la base de datos de destino y que haya una cuenta `ADMIN` operativa. Probá la migración con una copia autorizada antes del despliegue.
2. Usá el flujo habitual de despliegue. `npm run build` ejecuta `prisma migrate deploy` contra la base indicada en `DATABASE_URL` antes de compilar.
3. Confirmá que la Home sea pública, que el administrador pueda entrar a Agenda, Caja, Métricas y Liquidaciones, y que un empleado vea sus propias liquidaciones. La ruta `/plataforma/modulos` debe devolver 404.

La configuración modular anterior y sus auditorías se conservan en sus tablas históricas. El ENUM de TiDB conserva el valor previo como etiqueta histórica para mantener sus ordinales. Los accesos validan una lista explícita de roles comerciales. La aplicación obtiene la disponibilidad de cada función de sus permisos y requisitos operativos.
