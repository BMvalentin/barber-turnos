export function esRutaPublicaConDecoraciones(pathname: string) {
  return pathname === "/" || pathname === "/legal" || pathname.startsWith("/legal/");
}
