import type { EmpresaMapa } from './tipos';

/**
 * EMPRESAS FICTICIAS — SOLO PARA PROBAR EL MAPA.
 *
 * - No son empresas reales. Nombres, direcciones y teléfonos son inventados
 *   y llevan la marca "PRUEBA".
 * - Las coordenadas son puntos aproximados del centro de cada municipio,
 *   no la ubicación de ningún negocio.
 * - Varias están juntas en Valencia ciudad para comprobar la agrupación.
 * - Se eliminarán cuando se carguen los datos reales (Fase 3).
 */
const base: Array<Omit<EmpresaMapa, 'id' | 'prueba'>> = [
  { nombre: 'PRUEBA Instalaciones Alfa', municipio: 'Valencia', provincia: 'Valencia', lat: 39.4699, lng: -0.3763, direccion: 'Dirección de prueba 1', telefono: '000 000 001' },
  { nombre: 'PRUEBA Electricidad Beta', municipio: 'Valencia', provincia: 'Valencia', lat: 39.4740, lng: -0.3700 },
  { nombre: 'PRUEBA Montajes Gamma', municipio: 'Valencia', provincia: 'Valencia', lat: 39.4660, lng: -0.3820, telefono: '000 000 003' },
  { nombre: 'PRUEBA Electro Delta', municipio: 'Valencia', provincia: 'Valencia', lat: 39.4720, lng: -0.3880, direccion: 'Dirección de prueba 4' },
  { nombre: 'PRUEBA Instalaciones Épsilon', municipio: 'Valencia', provincia: 'Valencia', lat: 39.4630, lng: -0.3710 },
  { nombre: 'PRUEBA Eléctrica Zeta', municipio: 'Gandia', provincia: 'Valencia', lat: 38.9680, lng: -0.1810, direccion: 'Dirección de prueba 6', telefono: '000 000 006' },
  { nombre: 'PRUEBA Instalaciones Eta', municipio: 'Xàtiva', provincia: 'Valencia', lat: 38.9900, lng: -0.5180 },
  { nombre: 'PRUEBA Electricidad Theta', municipio: 'Requena', provincia: 'Valencia', lat: 39.4880, lng: -1.1010, telefono: '000 000 008' },
  { nombre: 'PRUEBA Montajes Iota', municipio: 'Sagunto', provincia: 'Valencia', lat: 39.6800, lng: -0.2730 },
  { nombre: 'PRUEBA Electro Kappa', municipio: 'Castellón de la Plana', provincia: 'Castellón', lat: 39.9860, lng: -0.0510, direccion: 'Dirección de prueba 10', telefono: '000 000 010' },
  { nombre: 'PRUEBA Instalaciones Lambda', municipio: 'Castellón de la Plana', provincia: 'Castellón', lat: 39.9900, lng: -0.0450 },
  { nombre: 'PRUEBA Eléctrica Mu', municipio: 'Vinaròs', provincia: 'Castellón', lat: 40.4700, lng: 0.4750 },
  { nombre: 'PRUEBA Electricidad Nu', municipio: 'Vila-real', provincia: 'Castellón', lat: 39.9380, lng: -0.1010, telefono: '000 000 013' },
  { nombre: 'PRUEBA Montajes Xi', municipio: 'Segorbe', provincia: 'Castellón', lat: 39.8510, lng: -0.4890 },
];

export const EMPRESAS_PRUEBA: EmpresaMapa[] = base.map((e, i) => ({
  ...e,
  id: `prueba-${i + 1}`,
  prueba: true,
}));
