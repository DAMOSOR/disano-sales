/** Fecha (en milisegundos) de un valor de Firestore: Timestamp, Date o número. 0 si no hay. */
export function milisDe(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v instanceof Date) return v.getTime();
  if (v && typeof (v as { toMillis?: unknown }).toMillis === 'function') return (v as { toMillis: () => number }).toMillis();
  return 0;
}

/** ¿Hubo una carga de empresas desde el ordenador después de la última descarga del móvil? */
export function hayCargaNueva(ultimaCarga: number, ultimaDescarga: number): boolean {
  return ultimaCarga > 0 && ultimaCarga > ultimaDescarga;
}
