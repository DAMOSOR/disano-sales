import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { distanciaKm, empresasCercanas, formatearDistancia } from '../empresas/distancia';
import { documentoAEmpresa } from '../empresas/convertir';
import { tieneUbicacion, type Empresa } from '../empresas/tipos';

// Datos ficticios solo para las pruebas automáticas.
const FICTICIAS: Empresa[] = [
  { id: 'a', nombre: 'PRUEBA Lejana', municipio: 'Vinaròs', lat: 40.47, lng: 0.475 },
  { id: 'b', nombre: 'PRUEBA Cercana', municipio: 'València', lat: 39.47, lng: -0.376 },
  { id: 'c', nombre: 'PRUEBA Sin ubicación', municipio: 'Onda' },
  { id: 'd', nombre: 'PRUEBA Media', municipio: 'Sagunt', lat: 39.68, lng: -0.273, duplicado: { estado: 'PROBABLE', con: ['x'] } },
];

const estado = { empresas: FICTICIAS, cargando: false, error: '', actualizadoEn: null, desdeCache: false, actualizar: vi.fn() };
vi.mock('../empresas/EmpresasContext', () => ({ useEmpresas: () => estado }));

// Simulador del GPS con una función normal (vi.fn marca como no capturados los rechazos que sí se capturan).
const gps = vi.hoisted(() => ({ impl: (() => Promise.reject(new Error('sin configurar'))) as () => Promise<unknown> }));
vi.mock('../mapa/geolocalizacion', async (orig) => ({ ...(await orig<object>()), obtenerPosicion: () => gps.impl() }));

import EmpresasPage from '../pages/EmpresasPage';

afterEach(cleanup);
beforeEach(() => {
  gps.impl = () => Promise.reject(new Error('sin configurar'));
});

const renderListado = () =>
  render(
    <MemoryRouter>
      <EmpresasPage />
    </MemoryRouter>,
  );

describe('distancias', () => {
  it('calcula la distancia Valencia–Castellón (~64 km)', () => {
    const km = distanciaKm(39.4699, -0.3763, 39.986, -0.051);
    expect(km).toBeGreaterThan(60);
    expect(km).toBeLessThan(68);
  });
  it('formatea metros y kilómetros', () => {
    expect(formatearDistancia(0.234)).toBe('230 m');
    expect(formatearDistancia(3.456)).toBe('3,5 km');
    expect(formatearDistancia(42.6)).toBe('43 km');
  });
  it('ordena por distancia y descarta las que no tienen ubicación', () => {
    const r = empresasCercanas(FICTICIAS, 39.47, -0.37);
    expect(r.map((x) => x.empresa.id)).toEqual(['b', 'd', 'a']);
  });
});

describe('conversión desde Firestore', () => {
  it('toma las coordenadas solo de "ubicacion" y no inventa campos', () => {
    const e = documentoAEmpresa('aiecs-001', { nombre: 'X', municipio: 'Onda', ubicacion: { lat: 39.9, lng: -0.2 }, telefono: '' });
    expect(tieneUbicacion(e)).toBe(true);
    expect(e.telefono).toBeUndefined();
    const sin = documentoAEmpresa('aiecs-002', { nombre: 'Y', ubicacion: null });
    expect(tieneUbicacion(sin)).toBe(false);
  });
  it('conserva la marca de duplicado', () => {
    const e = documentoAEmpresa('z', { nombre: 'Z', duplicado: { estado: 'PROBABLE', con: ['w'], revisado: false } });
    expect(e.duplicado?.estado).toBe('PROBABLE');
  });
});

describe('pantalla Empresas', () => {
  it('lista todas, incluidas las que no tienen ubicación', () => {
    renderListado();
    const lista = screen.getByRole('list', { name: 'Listado de empresas' });
    expect(within(lista).getAllByRole('button')).toHaveLength(4);
    expect(within(lista).getByText('PRUEBA Sin ubicación')).toBeInTheDocument();
    expect(screen.getByText(/4 empresas · 3 en el mapa · 1 sin ubicación verificada/)).toBeInTheDocument();
  });

  it('filtra las que no tienen ubicación', () => {
    renderListado();
    fireEvent.click(screen.getByRole('button', { name: 'Sin ubicación' }));
    const lista = screen.getByRole('list', { name: 'Listado de empresas' });
    expect(within(lista).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringContaining('PRUEBA Sin ubicación')]);
  });

  it('muestra las cercanas ordenadas con distancia y abre la ficha', async () => {
    gps.impl = async () => ({ lat: 39.47, lng: -0.37, precision: 20 });
    renderListado();
    fireEvent.click(screen.getByRole('button', { name: /Empresas cercanas/ }));
    const lista = await screen.findByRole('list', { name: 'Empresas cercanas' });
    const items = within(lista).getAllByRole('button');
    expect(items.map((b) => b.querySelector('.lista-nombre')?.textContent)).toEqual(['PRUEBA Cercana', 'PRUEBA Media', 'PRUEBA Lejana']);
    expect(items[0]).toHaveTextContent('València');
    fireEvent.click(items[0]);
    expect(screen.getByRole('heading', { name: 'PRUEBA Cercana' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cómo llegar (Google Maps)' })).toBeInTheDocument();
  });

  it('si se deniega el GPS, avisa y el listado sigue funcionando', async () => {
    // Se usa el código real de GPS con un navegador que deniega el permiso (como en el móvil).
    const real = await vi.importActual<typeof import('../mapa/geolocalizacion')>('../mapa/geolocalizacion');
    gps.impl = real.obtenerPosicion;
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (_ok: unknown, error: (e: { code: number }) => void) => error({ code: 1 }) },
    });
    renderListado();
    fireEvent.click(screen.getByRole('button', { name: /Empresas cercanas/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Permiso de ubicación denegado');
    vi.unstubAllGlobals();
    expect(screen.getByRole('list', { name: 'Listado de empresas' })).toBeInTheDocument();
  });
});
