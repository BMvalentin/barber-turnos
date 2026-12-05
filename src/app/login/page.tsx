import PaginaIngreso from "@/components/auth/PaginaIngreso";
import { redirigirSesionIniciada } from "@/lib/seguridad/resolver-destino-post-login";

export default async function LoginPage() {
  await redirigirSesionIniciada();
  return <PaginaIngreso />;
}
