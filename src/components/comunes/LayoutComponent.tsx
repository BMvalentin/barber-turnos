"use client";
import { Header } from "@/components/inicio/Header";
import SessionWrapper from "@/components/providers/SessionWrapper";
import type { Session } from "next-auth";
import { usePathname } from "next/navigation";

type ConfiguracionHeader = {
  name?: string | null;
  logo?: string | null;
};

export default function LayoutComponent({
  children,
  session,
  config,
  reservas,
  agenda,
}: {
  children: React.ReactNode;
  session: Session | null;
  reservas: boolean;
  agenda: boolean;
  config?: ConfiguracionHeader | null;
}) {
  const pathname = usePathname();
  const ocultarHeader = pathname.startsWith("/admin") || pathname.startsWith("/plataforma/");

  return (
    <SessionWrapper session={session}>
      {!ocultarHeader && <Header config={config} reservas={reservas} agenda={agenda} />}
      {children}
    </SessionWrapper>
  );
}
