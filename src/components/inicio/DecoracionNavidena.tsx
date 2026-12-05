"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import styles from "./DecoracionNavidena.module.css";
import type { DecoracionTemporalProgramada } from "@/lib/decoraciones-temporales/obtener-decoraciones-activas";

const MEDIA_MOVIL = "(max-width: 640px)";

function suscribirseAnchoMovil(alCambiar: () => void) {
  const consulta = window.matchMedia(MEDIA_MOVIL);
  consulta.addEventListener("change", alCambiar);
  return () => consulta.removeEventListener("change", alCambiar);
}

function obtenerCantidadParticulas() {
  return window.matchMedia(MEDIA_MOVIL).matches ? 8 : 24;
}

function obtenerCantidadParticulasServidor() {
  return 24;
}

export default function DecoracionNavidena({
  decoracion,
  pestanaVisible,
}: {
  decoracion: DecoracionTemporalProgramada;
  pestanaVisible: boolean;
}) {
  const capaNieveRef = useRef<HTMLDivElement>(null);
  const mostrarLuces = decoracion.elementos.luces === true;
  const mostrarNieve = decoracion.elementos.nieve === true;
  const cantidadParticulas = useSyncExternalStore(
    suscribirseAnchoMovil,
    obtenerCantidadParticulas,
    obtenerCantidadParticulasServidor,
  );

  useEffect(() => {
    const capaNieve = capaNieveRef.current;
    const dispositivoConPuntero = window.matchMedia("(hover: hover) and (pointer: fine)");
    const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!capaNieve || !dispositivoConPuntero.matches || movimientoReducido.matches) return;

    let fotogramaPendiente = 0;
    let posicionX = 0;
    let posicionY = 0;

    const actualizarParalaje = () => {
      fotogramaPendiente = 0;
      capaNieve.style.setProperty("--paralaje-regalo-x", `${posicionX * -0.55}px`);
      capaNieve.style.setProperty("--paralaje-regalo-y", `${posicionY * -0.25}px`);
      capaNieve.style.setProperty("--paralaje-muneco-x", `${posicionX * 0.35}px`);
      capaNieve.style.setProperty("--paralaje-muneco-y", `${posicionY * 0.2}px`);
      capaNieve.style.setProperty("--giro-muneco", `${posicionX * 0.35}deg`);
    };

    const seguirPuntero = (evento: PointerEvent) => {
      posicionX = (evento.clientX / window.innerWidth - 0.5) * 18;
      posicionY = (evento.clientY / window.innerHeight - 0.5) * 10;
      if (!fotogramaPendiente) fotogramaPendiente = window.requestAnimationFrame(actualizarParalaje);
    };

    window.addEventListener("pointermove", seguirPuntero, { passive: true });
    return () => {
      window.removeEventListener("pointermove", seguirPuntero);
      if (fotogramaPendiente) window.cancelAnimationFrame(fotogramaPendiente);
    };
  }, []);

  if (!mostrarLuces && !mostrarNieve) return null;

  return (
    <>
      {mostrarLuces && (
        <div
          className={styles.guirnalda}
          data-intensidad={decoracion.intensidad}
          data-pausado={!pestanaVisible}
          aria-hidden="true"
        >
          <svg className={styles.alambre} viewBox="0 0 1440 36" preserveAspectRatio="none" focusable="false">
            <path d="M0 0 C145 34 210 34 360 10 S590 0 720 12 S1080 34 1440 0" />
          </svg>
          {Array.from({ length: 9 }, (_, indice) => (
            <span key={indice} className={styles.bombilla} data-color={indice % 5} />
          ))}
        </div>
      )}

      {mostrarNieve && (
        <div
          ref={capaNieveRef}
          className={styles.nieve}
          data-intensidad={decoracion.intensidad}
          data-pausado={!pestanaVisible}
          aria-hidden="true"
        >
          <svg className={styles.acumulacion} viewBox="0 0 1440 150" preserveAspectRatio="none" focusable="false">
            <defs>
              <linearGradient id="gradiente-acumulacion-nieve" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#f4f8ff" stopOpacity="0.82" />
                <stop offset="1" stopColor="#dce8f6" stopOpacity="0.96" />
              </linearGradient>
            </defs>
            <path d="M0 84C78 48 130 45 206 68c72 23 116 40 205 31 98-10 148-24 244-9 112 18 194 29 296 10 100-18 144-55 238-46 96 9 161 47 251 27v69H0Z" fill="url(#gradiente-acumulacion-nieve)" />
            <path d="M0 107c88-30 155-20 238 2 76 20 127 17 219 4 100-14 151-9 244 10 99 20 174 8 271-9 102-17 178-3 268 13 70 13 133 7 200-7v30H0Z" fill="#fff" fillOpacity="0.88" />
          </svg>
          <svg className={styles.regalo} viewBox="0 0 88 96" focusable="false">
            <path d="M12 37h64v52H12z" fill="#9f302d" />
            <path d="M8 30h72v14H8z" fill="#c9493f" />
            <path d="M37 30h14v59H37z" fill="#e7bd67" />
            <path d="M44 30C14 28 18 4 32 8c9 3 12 16 12 22Zm0 0C74 28 70 4 56 8c-9 3-12 16-12 22Z" fill="none" stroke="#e7bd67" strokeLinecap="round" strokeWidth="6" />
            <path d="M16 48v35m56-35v35" stroke="#fff" strokeOpacity="0.18" strokeWidth="2" />
          </svg>
          <svg className={styles.muneco} viewBox="0 0 100 150" focusable="false">
            <ellipse cx="51" cy="137" rx="38" ry="8" fill="#b8cce1" fillOpacity="0.5" />
            <circle cx="50" cy="105" r="34" fill="#fff" />
            <circle cx="50" cy="52" r="25" fill="#fff" />
            <path d="M29 37h42l-5-10H34Z" fill="#292a30" />
            <path d="M36 15h28l6 23H30Z" fill="#292a30" />
            <path d="M28 73c12 9 31 11 45 0l4 10c-15 13-40 11-53 0Z" fill="#b83b35" />
            <circle cx="42" cy="50" r="2.5" fill="#242832" />
            <circle cx="59" cy="50" r="2.5" fill="#242832" />
            <path d="m50 55 18 5-18 5Z" fill="#e99048" />
            <circle cx="51" cy="91" r="3" fill="#343640" />
            <circle cx="51" cy="106" r="3" fill="#343640" />
            <circle cx="51" cy="121" r="3" fill="#343640" />
          </svg>
          {Array.from({ length: decoracion.intensidad === "suave" ? Math.min(cantidadParticulas, 12) : cantidadParticulas }, (_, indice) => (
            <span key={indice} className={styles.particula} aria-hidden="true">
              <svg className={styles.copo} viewBox="0 0 100 100" focusable="false">
                <g transform="translate(50 50)" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M0-44V44M0-31l-9-10m9 10 9-10M0-15l-11-11m11 11 11-11M0 15l-11 11m11-11 11 11M0 31l-9 10m9-10 9 10" />
                  <path transform="rotate(60)" d="M0-44V44M0-31l-9-10m9 10 9-10M0-15l-11-11m11 11 11-11M0 15l-11 11m11-11 11 11M0 31l-9 10m9-10 9 10" />
                  <path transform="rotate(120)" d="M0-44V44M0-31l-9-10m9 10 9-10M0-15l-11-11m11 11 11-11M0 15l-11 11m11-11 11 11M0 31l-9 10m9-10 9 10" />
                  <circle r="4" fill="currentColor" stroke="none" />
                </g>
              </svg>
            </span>
          ))}
        </div>
      )}
    </>
  );
}
