import { espacioActivo } from '../espacio/espacio';
import { ZONAS } from '../espacio/zonas';

/** Ámbito geográfico del usuario activo: las provincias de su zona (ver espacio/zonas.ts). */
export const limitesAmbito = () => ZONAS[espacioActivo().zona].ambito;
/** Margen para poder desplazarse un poco fuera del ámbito sin perderse. */
export const limitesNavegacion = () => ZONAS[espacioActivo().zona].navegacion;
export const centroInicial = () => ZONAS[espacioActivo().zona].centro;
export const ZOOM_INICIAL = 8;
export const ZOOM_MINIMO = 7;

export function dentroDelAmbito(lat: number, lng: number): boolean {
  const [[s, o], [n, e]] = limitesAmbito();
  return lat >= s && lat <= n && lng >= o && lng <= e;
}
