import { Outfit } from "next/font/google";
import { cookies } from "next/headers";
import Script from "next/script";
import "./globals.css";
import LayoutComponent from "@/components/comunes/LayoutComponent";
import AppGate from "@/components/comunes/AppGate";
import ConsentimientoInicial from "@/components/legal/ConsentimientoInicial";
import ModalInstalarApp from "@/components/instalacion/ModalInstalarApp";
import { ProveedorConsentimientoLegal } from "@/contextos/ContextoConsentimientoLegal";
import { Toaster } from "sonner";
import { obtenerConfigCacheada } from "@/lib/obtener-config-cacheada";
import { crearVariablesTema } from "@/lib/contraste/crear-variables-tema";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import { leerIntencionConsentimiento } from "@/lib/legal/intencion-cookies";
import { obtenerAmbitoBaseDatos } from "@/lib/conexion-base-datos";
import { ProveedorDecoracionesTemporales } from "@/contextos/ContextoDecoracionesTemporales";
import { obtenerDecoracionesProgramadas } from "@/lib/decoraciones-temporales/obtener-decoraciones-activas";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
});

export { generateMetadata } from "./metadata";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [config, session, consentimiento, ambitoBaseDatos] = await Promise.all([
    obtenerConfigCacheada(),
    requerirSesion(),
    leerIntencionConsentimiento(),
    obtenerAmbitoBaseDatos(),
  ]);

  // El render de servidor no puede aplicar la limpieza de cookies de Auth.js.
  const revisarCookieSesion = session === null && (await cookies()).getAll().some(
    ({ name }) => /^(?:__Secure-)?authjs\.session-token(?:\.\d+)?$/.test(name),
  );

  const variablesTema = crearVariablesTema({
    primario: config?.primaryColor,
    secundario: config?.secondaryColor,
    fondo: config?.bgColor,
  });
  const ahoraInicial = Date.now();
  const decoracionesProgramadas = obtenerDecoracionesProgramadas(config?.decoracionesTemporales, new Date(ahoraInicial));

  return (
    <html
      lang="es"
      data-ambito-base-datos={ambitoBaseDatos ?? undefined}
      suppressHydrationWarning
      style={
        {
          ...variablesTema,
        } as React.CSSProperties
      }
    >
      <body className={`${outfit.variable} antialiased`}>
        <Script id="preferencia-sidebar-admin" strategy="beforeInteractive">
          {`try {
            const clave = "mayoraz-sidebar-collapsed";
            const cookie = document.cookie.split("; ").find((entrada) => entrada.startsWith(clave + "="))?.split("=")[1];
            const guardado = localStorage.getItem(clave) ?? localStorage.getItem("admin-sidebar-collapsed");
            if (cookie === "1" || cookie === "0") {
              if (guardado !== cookie) localStorage.setItem(clave, cookie);
            } else if (guardado === "1" || guardado === "0") {
              if (guardado === "1") document.documentElement.dataset.adminSidebarColapsadoInicial = "true";
              document.cookie = clave + "=" + guardado + "; Path=/; Max-Age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
            }
          } catch {}`}
        </Script>
        <ProveedorDecoracionesTemporales decoraciones={decoracionesProgramadas} ahoraInicial={ahoraInicial}>
          <LayoutComponent
            key={ambitoBaseDatos}
            session={revisarCookieSesion ? undefined : session}
            config={{ name: config?.name, logo: config?.logo }}
          >
            <AppGate
              barberiaNombre={config?.name}
              logoUrl={config?.logo}
              descripcion={config?.description}
              localidad={config?.city}
              instagram={config?.instagram}
              whatsapp={config?.whatsapp}
              telefono={config?.phone}
              email={config?.email}
              direccion={config?.address}
              ciudad={config?.city}
            >
              <ProveedorConsentimientoLegal aceptadoInicial={Boolean(consentimiento)}>
                <ConsentimientoInicial />
                {children}
                <ModalInstalarApp />
                <Toaster
                  position="bottom-right"
                  richColors
                  closeButton
                  theme="dark"
                  toastOptions={{ duration: 4000 }}
                  style={
                    {
                      "--normal-bg": "var(--page-bg)",
                      "--normal-border":
                        "color-mix(in srgb, var(--page-bg-foreground) 15%, transparent)",
                      "--normal-text": "var(--page-bg-foreground)",
                      "--width": "22rem",
                    } as React.CSSProperties
                  }
                />
              </ProveedorConsentimientoLegal>
            </AppGate>
          </LayoutComponent>
        </ProveedorDecoracionesTemporales>
      </body>
    </html>
  );
}
