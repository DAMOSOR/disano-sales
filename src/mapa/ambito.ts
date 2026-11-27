/**
 * Ámbito geográfico de DISANO SALES: provincias de Valencia y Castellón.
 * Límites aproximados (rectángulo que contiene ambas provincias).
 */
export const LIMITES_AMBITO: [[number, number], [number, number]] = [
  [38.68, -1.53], // suroeste (sur de la provincia de Valencia)
  [40.79, 0.55], // noreste (norte de la provincia de Castellón)
];

/** Margen para poder desplazarse un poco fuera del ámbito sin perderse. */
export const LIMITES_NAVEGACION: [[number, number], [number, number]] = [
  [38.0, -2.5],
  [41.5, 1.5],
];

/** Vista inicial: provincia de Valencia. */
export const CENTRO_VALENCIA: [number, number] = [39.42, -0.65];
export const ZOOM_INICIAL = 8;
export const ZOOM_MINIMO = 7;

export function dentroDelAmbito(lat: number, lng: number): boolean {
  const [[s, o], [n, e]] = LIMITES_AMBITO;
  return lat >= s && lat <= n && lng >= o && lng <= e;
}
