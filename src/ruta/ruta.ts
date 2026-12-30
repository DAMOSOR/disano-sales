import { useEffect, useState } from 'react';
import { distanciaKm } from '../empresas/distancia';
import { claveLocal } from '../espacio/espacio';

/** Una parada de la ruta del día: obra, constructora o instaladora con coordenadas. */
export interface Parada {
  id: string;
  tipo: 'obra' | 'constructora' | 'instaladora';
  nombre: string;
  lat: number;
  lng: number;
  municipio?: string;
  /** Cliente VIP (constructora o instaladora). */
  vip?: boolean;
  /** Ya visitada hoy. */
  hecha?: boolean;
  /** Visita guardada al marcarla (para quitarla si se vuelve a dejar pendiente). */
  visitaId?: string;
}

const CLAVE = 'disano-ruta-del-dia';
const EVENTO = 'disano-ruta-cambio';
/** Google Maps admite hasta 9 paradas intermedias + el destino en un mismo enlace. */
export const PARADAS_POR_TRAMO = 10;

export const claveParada = (p: Pick<Parada, 'tipo' | 'id'>) => `${p.tipo}:${p.id}`;

// La ruta se guarda solo en este móvil (es la planificación del día, no un dato comercial).
export function leerRuta(): Parada[] {
  try {
    const x = JSON.parse(localStorage.getItem(claveLocal(CLAVE)) ?? '[]');
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}

export function guardarRuta(paradas: Parada[]) {
  try {
    localStorage.setItem(claveLocal(CLAVE), JSON.stringify(paradas));
  } catch {
    /* sin almacenamiento: la ruta dura mientras la app esté abierta */
  }
  memoria = { clave: claveLocal(CLAVE), paradas };
  window.dispatchEvent(new Event(EVENTO));
}

// Va con su clave: si en el mismo móvil entra otro usuario, no ve la ruta del anterior.
let memoria: { clave: string; paradas: Parada[] } | null = null;
const actual = () => {
  const clave = claveLocal(CLAVE);
  if (memoria?.clave !== clave) memoria = { clave, paradas: leerRuta() };
  return memoria.paradas;
};

/** Estado de la ruta compartido entre pantallas (mapa, fichas y la propia ruta). */
export function useRuta() {
  const [paradas, setParadas] = useState<Parada[]>(actual);
  useEffect(() => {
    const al = () => setParadas(actual());
    window.addEventListener(EVENTO, al);
    return () => window.removeEventListener(EVENTO, al);
  }, []);
  const esta = (p: Pick<Parada, 'tipo' | 'id'>) => paradas.some((x) => claveParada(x) === claveParada(p));
  return {
    paradas,
    esta,
    alternar: (p: Parada) =>
      guardarRuta(esta(p) ? actual().filter((x) => claveParada(x) !== claveParada(p)) : [...actual(), { ...p, hecha: false }]),
    cambiar: (nuevas: Parada[]) => guardarRuta(nuevas),
  };
}

/**
 * Ordena las paradas yendo siempre a la más cercana (en línea recta) desde el punto de salida.
 * Las ya visitadas se quedan al principio, en su orden.
 */
export function ordenarPorCercania(paradas: Parada[], salida: { lat: number; lng: number }): Parada[] {
  const hechas = paradas.filter((p) => p.hecha);
  const quedan = paradas.filter((p) => !p.hecha);
  const orden: Parada[] = [];
  let desde = salida;
  while (quedan.length) {
    let mejor = 0;
    for (let i = 1; i < quedan.length; i++) {
      if (distanciaKm(desde.lat, desde.lng, quedan[i].lat, quedan[i].lng) < distanciaKm(desde.lat, desde.lng, quedan[mejor].lat, quedan[mejor].lng)) mejor = i;
    }
    const [p] = quedan.splice(mejor, 1);
    orden.push(p);
    desde = p;
  }
  return [...hechas, ...orden];
}

/** Kilómetros en línea recta recorriendo las paradas en orden (orientativo). */
export function kmTotales(paradas: Parada[], salida?: { lat: number; lng: number } | null): number {
  const puntos = [...(salida ? [salida] : []), ...paradas];
  let km = 0;
  for (let i = 1; i < puntos.length; i++) km += distanciaKm(puntos[i - 1].lat, puntos[i - 1].lng, puntos[i].lat, puntos[i].lng);
  return km;
}

/**
 * Enlaces de Google Maps con las paradas pendientes en orden. Sin origen: sale desde donde estés.
 * Si hay más de 10 paradas se parte en tramos (límite de Google Maps).
 */
export function enlacesGoogleMaps(paradas: Parada[]): string[] {
  const quedan = paradas.filter((p) => !p.hecha);
  const tramos: string[] = [];
  for (let i = 0; i < quedan.length; i += PARADAS_POR_TRAMO) {
    const tramo = quedan.slice(i, i + PARADAS_POR_TRAMO);
    const coord = (p: Parada) => `${p.lat},${p.lng}`;
    const destino = tramo[tramo.length - 1];
    const intermedias = tramo.slice(0, -1);
    const p = new URLSearchParams({ api: '1', destination: coord(destino), travelmode: 'driving' });
    // El segundo tramo sale desde la última parada del anterior.
    if (i > 0) p.set('origin', coord(quedan[i - 1]));
    if (intermedias.length) p.set('waypoints', intermedias.map(coord).join('|'));
    tramos.push(`https://www.google.com/maps/dir/?${p.toString()}`);
  }
  return tramos;
}
