import PaginaIngreso from "@/components/auth/PaginaIngreso";
import { moduloVisible } from "@/lib/modulos/consultas";

export default async function LoginPage() {
  return <PaginaIngreso reservas={await moduloVisible("RESERVAS_ONLINE")} />;
}
