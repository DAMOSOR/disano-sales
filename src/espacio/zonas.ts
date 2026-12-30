/** Zonas de trabajo: cada usuario tiene la suya (provincias, límites del mapa y vista inicial). */
type Limites = [[number, number], [number, number]];

export const DATOS_PROVINCIA = {
  Valencia: { cp: '46', texto: ['valen'], busqueda: 'valencia', centro: [39.47, -0.376] },
  Castellón: { cp: '12', texto: ['castell'], busqueda: 'castellon castello', centro: [39.986, -0.05] },
  Albacete: { cp: '02', texto: ['albacete'], busqueda: 'albacete', centro: [38.995, -1.856] },
  Alicante: { cp: '03', texto: ['alicant', 'alacant'], busqueda: 'alicante alacant', centro: [38.346, -0.491] },
  Murcia: { cp: '30', texto: ['murcia'], busqueda: 'murcia', centro: [37.984, -1.129] },
} as const satisfies Record<string, { cp: string; texto: readonly string[]; busqueda: string; centro: readonly [number, number] }>;
export type NombreProvincia = keyof typeof DATOS_PROVINCIA;

interface Zona {
  provincias: readonly NombreProvincia[];
  /** Rectángulo que contiene las provincias (suroeste, noreste). */
  ambito: Limites;
  /** Hasta dónde se puede desplazar el mapa. */
  navegacion: Limites;
  centro: [number, number];
}

export const ZONAS = {
  levante: {
    provincias: ['Valencia', 'Castellón', 'Albacete'],
    ambito: [[38.0, -3.1], [40.79, 0.55]],
    navegacion: [[37.5, -3.8], [41.5, 1.5]],
    centro: [39.42, -0.65],
  },
  sureste: {
    provincias: ['Alicante', 'Murcia'],
    ambito: [[37.35, -2.37], [38.9, 0.27]],
    navegacion: [[36.7, -3.4], [39.7, 1.2]],
    centro: [38.12, -0.95],
  },
} satisfies Record<string, Zona>;
export type ZonaId = keyof typeof ZONAS;

export const esZona = (z: unknown): z is ZonaId => typeof z === 'string' && Object.hasOwn(ZONAS, z);
