import { moduloVisible } from "@/lib/modulos/consultas";
import { obtenerServiciosActivos } from "@/lib/consultas/obtener-servicios-activos";
import { obtenerDiasLaboralesActivos } from "@/lib/consultas/obtener-dias-laborales-activos";
import { obtenerBarberosConRelaciones } from "@/lib/consultas/obtener-barberos-con-relaciones";

import BarberoList from "@/components/barbero/BarberoList";
import { requerirPanel } from "@/lib/seguridad/requerir-admin";
import { redirect } from "next/navigation";

async function getData(agenda: boolean, barberoId?: string, soloEmpleados = false) {
  const [servicios, diasLaborales, barberos] = await Promise.all([
    agenda ? obtenerServiciosActivos() : [],
    agenda ? obtenerDiasLaboralesActivos() : [],
    obtenerBarberosConRelaciones(barberoId, soloEmpleados, agenda),
  ]);

  const serializedBarberos = barberos.map(barbero => ({
    ...barbero,
    servicios: barbero.servicios.map(sb => ({
      ...sb,
      servicio: {
        ...sb.servicio,
        precio: Number(sb.servicio.precio),
        senia: sb.servicio.senia ? Number(sb.servicio.senia) : null,
        descuento: sb.servicio.descuento ? Number(sb.servicio.descuento) : null,
      }
    }))
  }));

  return {
    servicios,
    diasLaborales,
    barberos: serializedBarberos,
  };
}

export default async function BarberosPage() {
  const contexto = await requerirPanel();
  if (!contexto) redirect("/dashboard");
  const agenda = await moduloVisible("AGENDA_INTERNA");
  const esEmpleado = contexto.rol === "EMPLEADO";
  const { servicios, diasLaborales, barberos } = await getData(
    agenda,
    esEmpleado ? contexto.barberoId ?? undefined : undefined,
    !esEmpleado,
  );

  return (
    <div className="admin-pagina">
      <header className="admin-encabezado">
        <div>
          <h1>
            {esEmpleado ? "Mi perfil profesional" : "Empleados"}
          </h1>
          <p>
            {esEmpleado
              ? "Consultá y actualizá la información de tu perfil."
              : agenda ? "Administrá los perfiles de tus empleados y sus horarios." : "Administrá los perfiles de tus empleados."}
          </p>
        </div>
      </header>

      <BarberoList agenda={agenda}
        barberos={barberos}
        servicios={servicios}
        diasLaborales={diasLaborales}
        soloEdicionPropia={esEmpleado}
      />
    </div>
  );
}
