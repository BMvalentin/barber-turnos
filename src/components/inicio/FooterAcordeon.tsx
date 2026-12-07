import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./FooterAcordeon.module.css";

export function FooterAcordeon({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className={styles.seccion}>
      <summary className={styles.disparador}>
        <span>{titulo}</span>
        <ChevronDown className={styles.icono} size={17} aria-hidden="true" />
      </summary>
      <div className={styles.contenido}>{children}</div>
    </details>
  );
}
