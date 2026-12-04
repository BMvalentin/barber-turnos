export const IDS_MODULOS = [
  "AGENDA_INTERNA",
  "RESERVAS_ONLINE",
  "COBROS_ONLINE",
  "NOTIFICACIONES_TURNOS",
  "MOVIMIENTOS",
  "LIQUIDACIONES_EMPLEADOS",
] as const;

export type IdModulo = (typeof IDS_MODULOS)[number];
export type ImplementacionModulo = "INTEGRACION_PENDIENTE" | "PENDIENTE_IMPLEMENTACION" | "OPERATIVO";

type DefinicionModulo<Id extends IdModulo> = {
  id: Id;
  nombre: string;
  descripcion: string;
  funcionalidades: readonly string[];
  requiere: readonly IdModulo[];
  alDesactivar?: string;
  integracionesOpcionales: readonly IdModulo[];
  implementacion: ImplementacionModulo;
  habilitadoInicialmente: boolean;
};

export const NUCLEO = {
  nombre: "Núcleo del sistema",
  descripcion: "Autenticación, roles y permisos, perfiles, empleados, configuración básica y panel administrativo.",
  siempreActivo: true,
} as const;

export const CATALOGO_MODULOS: { [Id in IdModulo]: DefinicionModulo<Id> } = {
  AGENDA_INTERNA: {
    id: "AGENDA_INTERNA",
    nombre: "Agenda interna",
    descripcion: "Organizá el trabajo del equipo y registrá turnos desde el panel.",
    funcionalidades: ["Turnos manuales y calendario", "Servicios y horarios", "Disponibilidad y estados", "Registro manual de cobros"],
    alDesactivar: "Revisá turnos futuros, cancelaciones y estados en Turnos pendientes.",
    requiere: [],
    integracionesOpcionales: ["MOVIMIENTOS", "LIQUIDACIONES_EMPLEADOS"],
    implementacion: "OPERATIVO",
    habilitadoInicialmente: true,
  },
  RESERVAS_ONLINE: {
    id: "RESERVAS_ONLINE",
    nombre: "Reservas online",
    descripcion: "Publicá el sitio del comercio para que los clientes reserven sus turnos.",
    funcionalidades: ["Home y personalización del sitio", "Registro de clientes", "Reserva online y panel de clientes"],
    alDesactivar: "Los clientes con turnos previos pueden ingresar para consultar y cancelar sus reservas.",
    requiere: ["AGENDA_INTERNA"],
    integracionesOpcionales: ["COBROS_ONLINE", "NOTIFICACIONES_TURNOS"],
    implementacion: "OPERATIVO",
    habilitadoInicialmente: true,
  },
  COBROS_ONLINE: {
    id: "COBROS_ONLINE",
    nombre: "Cobros online",
    descripcion: "Ofrecé medios de pago para los turnos según la configuración del comercio.",
    funcionalidades: ["Mercado Pago y transferencia", "Señas y pagos completos", "Configuración y conciliación"],
    alDesactivar: "El equipo puede resolver transferencias pendientes y Mercado Pago sigue procesando acreditaciones y devoluciones.",
    requiere: ["AGENDA_INTERNA"],
    integracionesOpcionales: ["RESERVAS_ONLINE", "MOVIMIENTOS"],
    implementacion: "OPERATIVO",
    habilitadoInicialmente: true,
  },
  NOTIFICACIONES_TURNOS: {
    id: "NOTIFICACIONES_TURNOS",
    nombre: "Notificaciones de turnos",
    descripcion: "Comunicá recordatorios y cambios de turnos a los clientes y al equipo.",
    funcionalidades: ["Avisos push y recordatorios", "Correos operativos de turnos"],
    alDesactivar: "Se conservan los correos imprescindibles de cancelación de turnos existentes.",
    requiere: ["AGENDA_INTERNA"],
    integracionesOpcionales: ["RESERVAS_ONLINE"],
    implementacion: "OPERATIVO",
    habilitadoInicialmente: true,
  },
  MOVIMIENTOS: {
    id: "MOVIMIENTOS",
    nombre: "Movimientos",
    descripcion: "Registrá las entradas y salidas de dinero del comercio.",
    funcionalidades: ["Ingresos, egresos y categorías", "Medios de pago", "Historial financiero y balances"],
    alDesactivar: "El historial y las anulaciones manuales siguen disponibles. Las operaciones verificadas se pueden conciliar al reactivar.",
    requiere: [],
    integracionesOpcionales: ["AGENDA_INTERNA", "COBROS_ONLINE", "LIQUIDACIONES_EMPLEADOS"],
    implementacion: "OPERATIVO",
    habilitadoInicialmente: false,
  },
  LIQUIDACIONES_EMPLEADOS: {
    id: "LIQUIDACIONES_EMPLEADOS",
    nombre: "Liquidaciones y pagos a empleados",
    descripcion: "Administrá lo que se le debe y lo que se le pagó a cada empleado.",
    funcionalidades: ["Comisiones y ganancias", "Liquidaciones, pagos y adelantos", "Saldos pendientes e historial por empleado"],
    alDesactivar: "Se permite consultar el historial, pagar liquidaciones emitidas y aplicar adelantos ya registrados.",
    requiere: [],
    integracionesOpcionales: ["AGENDA_INTERNA", "MOVIMIENTOS"],
    implementacion: "OPERATIVO",
    habilitadoInicialmente: false,
  },
};

export function permiteCambiarModulo(id: IdModulo): boolean {
  return CATALOGO_MODULOS[id].implementacion === "OPERATIVO";
}
