import { tieneUbicacion, type Empresa, type EmpresaConUbicacion } from './tipos';

const RADIO_TIERRA_KM = 6371;
const rad = (g: number) => (g * Math.PI) / 180;

/** Distancia en línea recta (km) entre dos puntos. */
export function distanciaKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.sqrt(a));
}

export function formatearDistancia(km: number): string {
  if (km < 1) return `${Math.round(km * 1000 / 10) * 10} m`;
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(km)} km`;
}

export interface EmpresaCercana {
  empresa: EmpresaConUbicacion;
  km: number;
}

/** Empresas con ubicación verificada, ordenadas de más cercana a más lejana. */
export function empresasCercanas(empresas: Empresa[], lat: number, lng: number, limite = 50): EmpresaCercana[] {
  return empresas
    .filter(tieneUbicacion)
    .map((empresa) => ({ empresa, km: distanciaKm(lat, lng, empresa.lat, empresa.lng) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, limite);
}
