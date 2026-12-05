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
  it('lee la marca VIP solo si es true', () => {
    expect(documentoAEmpresa('v', { nombre: 'V', vip: true }).vip).toBe(true);
    expect(documentoAEmpresa('w', { nombre: 'W', vip: 'sí' }).vip).toBeUndefined();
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
    expect(within(lista).getAllByRole('link')).toHaveLength(4);
    expect(within(lista).getByText('PRUEBA Sin ubicación')).toBeInTheDocument();
    expect(screen.getByText(/4 empresas · 3 en el mapa · 1 sin ubicación verificada/)).toBeInTheDocument();
  });

  it('filtra las que no tienen ubicación', () => {
    renderListado();
    fireEvent.click(screen.getByRole('button', { name: 'Sin ubicación' }));
    const lista = screen.getByRole('list', { name: 'Listado de empresas' });
    expect(within(lista).getAllByRole('link').map((b) => b.textContent)).toEqual([expect.stringContaining('PRUEBA Sin ubicación')]);
  });

  it('filtra por provincia, también Albacete aunque no tenga municipio', () => {
    estado.empresas = [...FICTICIAS, { id: 'albacete-x', nombre: 'PRUEBA Albacete SL', provincia: 'Albacete' }];
    try {
      renderListado();
      fireEvent.click(screen.getByRole('button', { name: 'Albacete' }));
      const lista = screen.getByRole('list', { name: 'Listado de empresas' });
      const filas = within(lista).getAllByRole('link');
      expect(filas).toHaveLength(1);
      expect(filas[0]).toHaveTextContent('PRUEBA Albacete SL');
      expect(filas[0]).toHaveTextContent('Albacete');
      expect(filas[0]).toHaveAttribute('href', '/instaladoras/albacete-x');
      fireEvent.click(screen.getByRole('button', { name: 'Todas las provincias' }));
      expect(within(screen.getByRole('list', { name: 'Listado de empresas' })).getAllByRole('link')).toHaveLength(5);
      cleanup();
      // Llegando desde el mapa con la provincia ya elegida.
      render(
        <MemoryRouter initialEntries={['/empresas?filtro=sin-ubicacion&provincia=Albacete']}>
          <EmpresasPage />
        </MemoryRouter>,
      );
      expect(screen.getByRole('button', { name: 'Albacete' })).toHaveAttribute('aria-pressed', 'true');
      expect(within(screen.getByRole('list', { name: 'Listado de empresas' })).getAllByRole('link')).toHaveLength(1);
    } finally {
      estado.empresas = FICTICIAS;
    }
  });

  it('muestra las cercanas ordenadas con distancia y enlaza a su ficha', async () => {
    gps.impl = async () => ({ lat: 39.47, lng: -0.37, precision: 20 });
    renderListado();
    fireEvent.click(screen.getByRole('button', { name: /Instaladoras cercanas/ }));
    const lista = await screen.findByRole('list', { name: 'Instaladoras cercanas' });
    const items = within(lista).getAllByRole('link');
    expect(items.map((b) => b.querySelector('.lista-nombre')?.textContent)).toEqual(['PRUEBA Cercana', 'PRUEBA Media', 'PRUEBA Lejana']);
    expect(items[0]).toHaveTextContent('València');
    // Cada fila abre la ficha completa de la instaladora.
    expect(items[0]).toHaveAttribute('href', '/instaladoras/b');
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
    fireEvent.click(screen.getByRole('button', { name: /Instaladoras cercanas/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Permiso de ubicación denegado');
    vi.unstubAllGlobals();
    expect(screen.getByRole('list', { name: 'Listado de empresas' })).toBeInTheDocument();
  });
});

describe('aviso de carga nueva desde el ordenador', () => {
  it('lee la fecha de Firestore en cualquier formato', async () => {
    const { milisDe } = await import('../empresas/cargaNueva');
    expect(milisDe({ toMillis: () => 1000 })).toBe(1000);
    expect(milisDe(new Date(2000))).toBe(2000);
    expect(milisDe(3000)).toBe(3000);
    expect(milisDe(undefined)).toBe(0);
    expect(milisDe('2026-12-05')).toBe(0);
  });
  it('solo descarga de nuevo si la carga es posterior a la última descarga', async () => {
    const { hayCargaNueva } = await import('../empresas/cargaNueva');
    expect(hayCargaNueva(2000, 1000)).toBe(true);
    expect(hayCargaNueva(1000, 2000)).toBe(false);
    expect(hayCargaNueva(0, 0)).toBe(false);
  });
});
