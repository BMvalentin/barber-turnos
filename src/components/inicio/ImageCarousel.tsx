"use client";

import Image from "next/image";
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import type { ServicioSlide } from "@/lib/servicio-imagenes/construir-slides";
import { formatearMoneda } from "@/lib/utils/formatear-moneda";
import styles from "./ServiciosScroll.module.css";

export function ImageCarousel({ slides }: { slides: ServicioSlide[] }) {
  const seccionRef = useRef<HTMLElement>(null);
  const pistaRef = useRef<HTMLDivElement>(null);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const indiceVisible = Math.min(indiceActivo, Math.max(0, slides.length - 1));
  const mover = (paso: number) => setIndiceActivo((actual) => Math.max(0, Math.min(slides.length - 1, Math.min(actual, slides.length - 1) + paso)));
  const [medidas, setMedidas] = useState({ distancia: 0, habilitado: false });

  const medir = useCallback(() => {
    const pista = pistaRef.current;
    const habilitado = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)").matches;
    const distancia = pista ? Math.max(0, pista.scrollWidth - pista.clientWidth) : 0;
    setMedidas((actuales) => actuales.distancia === distancia && actuales.habilitado === habilitado
      ? actuales
      : { distancia, habilitado });
  }, []);

  useLayoutEffect(() => {
    const pista = pistaRef.current;
    if (!pista) return;

    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(pista);
    Array.from(pista.children).forEach((hijo) => observador.observe(hijo));
    const consulta = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    consulta.addEventListener("change", medir);
    window.addEventListener("resize", medir);

    return () => {
      observador.disconnect();
      consulta.removeEventListener("change", medir);
      window.removeEventListener("resize", medir);
    };
  }, [medir, slides.length]);

  const { scrollYProgress } = useScroll({
    target: seccionRef,
    offset: ["start start", "end end"],
  });
  const desplazamiento = useTransform(scrollYProgress, [0, 1], [0, -medidas.distancia]);
  const altura = medidas.habilitado && medidas.distancia > 0
    ? `calc(100svh + ${medidas.distancia}px)`
    : undefined;
  const usarSticky = medidas.habilitado && medidas.distancia > 0;
  const manejarTeclas = (evento: KeyboardEvent<HTMLDivElement>) => {
    if (evento.key !== "ArrowRight" && evento.key !== "ArrowLeft") return;
    if (window.matchMedia("(max-width: 767px)").matches) {
      evento.preventDefault();
      mover(evento.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (!usarSticky) return;
    evento.preventDefault();
    const pasos = Math.max(1, slides.length - 1);
    window.scrollBy({
      top: (evento.key === "ArrowRight" ? 1 : -1) * Math.max(160, medidas.distancia / pasos),
      behavior: "smooth",
    });
  };

  if (slides.length === 0) return null;

  return (
    <section
      ref={seccionRef}
      id="servicios"
      aria-labelledby="titulo-servicios"
      className={styles.seccion}
      style={altura ? { height: altura } : undefined}
    >
      <div className={`${styles.marco} ${usarSticky ? styles.marcoActivo : ""}`}>
        <div className={styles.contenido}>
          <header className={styles.encabezado}>
            <h2 id="titulo-servicios" className={styles.titulo}>
              Nuestros <span>Servicios</span>
            </h2>
          </header>

          <div
            ref={pistaRef}
            className={`${styles.pista} ${usarSticky ? styles.pistaActiva : ""}`}
            role="region"
            aria-label="Servicios disponibles"
            tabIndex={0}
            onKeyDown={manejarTeclas}
          >
            <motion.div
              className={styles.fila}
              style={usarSticky ? { x: desplazamiento } : undefined}
            >
              {slides.map(({ servicio, imagen }, indice) => {
                const precioFinal = servicio.descuento > 0
                  ? Math.round(servicio.precio * (1 - servicio.descuento / 100))
                  : servicio.precio;

                return (
                  <article key={`${servicio.id}-${indice}`} className={`${styles.tarjeta} ${indice === indiceVisible ? styles.tarjetaVisible : ""}`}>
                    <div className={styles.imagen}>
                      <Image
                        src={imagen ?? servicio.srcImage ?? "/images/avatar-default.svg"}
                        alt=""
                        fill
                        sizes="(max-width: 767px) 82vw, 38vw"
                        className={styles.foto}
                      />
                    </div>
                    <div className={styles.detalle}>
                      <h3 className={styles.nombre}>{servicio.nombre}</h3>
                      <div className={styles.precio}>
                        <span><span className="sr-only">Precio actual </span>${formatearMoneda(precioFinal)}</span>
                        {servicio.descuento > 0 && (
                          <>
                            <s><span className="sr-only">Precio anterior </span>${formatearMoneda(servicio.precio)}</s>
                            <span className={styles.descuento}>
                              <span aria-hidden="true">−{servicio.descuento}%</span>
                              <span className="sr-only">{servicio.descuento}% de descuento</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </motion.div>
            {slides.length > 1 && (
              <div className={styles.controles}>
                <button type="button" aria-label="Servicio anterior" disabled={indiceVisible === 0} onClick={() => mover(-1)}>
                  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
                </button>
                <span className="sr-only" aria-live="polite">{slides[indiceVisible].servicio.nombre}</span>
                <button type="button" aria-label="Servicio siguiente" disabled={indiceVisible === slides.length - 1} onClick={() => mover(1)}>
                  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                </button>
              </div>
            )}
          </div>

          {!usarSticky && medidas.distancia > 0 && slides.length > 1 && (
            <p className={styles.pistaTactil}>Deslizá para explorar <span aria-hidden="true">→</span></p>
          )}
        </div>
      </div>
    </section>
  );
}
