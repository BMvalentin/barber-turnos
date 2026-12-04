import { redirect } from "next/navigation";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { moduloVisible } from "@/lib/modulos/consultas";
import { obtenerAvisosDesactivados, OPCIONES_AVISOS_TURNO } from "@/lib/notificaciones/politica-turnos";
import FormularioAvisosTurnos from "@/components/notificaciones/FormularioAvisosTurnos";

export default async function AvisosTurnosPage() {
  if (!(await requerirAdmin()) || !(await moduloVisible("NOTIFICACIONES_TURNOS"))) redirect("/admin");
  const desactivadas = await obtenerAvisosDesactivados();
  const opciones = Object.entries(OPCIONES_AVISOS_TURNO).map(([id, etiqueta]) => ({ id, etiqueta, habilitada: !desactivadas.has(id) }));
  return <div className="admin-pagina max-w-3xl">
    <header className="admin-encabezado"><div><h1>Avisos de turnos</h1><p>Elegí qué avisos enviar y a quién.</p></div></header>
    <FormularioAvisosTurnos opciones={opciones} />
  </div>;
}
