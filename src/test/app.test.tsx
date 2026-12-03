import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { variablesFaltantes } from '../firebase/config';
import { mensajeErrorAuth } from '../auth/mensajesError';
import { Rutas } from '../App';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ usuario: { email: 'prueba@ejemplo.com' }, cargando: false, entrar: vi.fn(), salir: vi.fn() }),
}));

// Leaflet necesita un navegador real; en estas pruebas de navegación se sustituye.
vi.mock('../mapa/MapaLeaflet', () => ({ default: () => <div data-testid="mapa-simulado" /> }));

// Firestore se sustituye por dos empresas ficticias: una con ubicación verificada y otra sin ella.
vi.mock('../empresas/EmpresasContext', () => ({
  useEmpresas: () => ({
    empresas: [
      { id: 't1', nombre: 'PRUEBA Con ubicación', lat: 39.47, lng: -0.37 },
      { id: 't2', nombre: 'PRUEBA Sin ubicación' },
    ],
    cargando: false,
    error: '',
    actualizadoEn: null,
    desdeCache: false,
    actualizar: vi.fn(),
  }),
}));

describe('configuración Firebase', () => {
  it('detecta variables vacías', () => {
    expect(variablesFaltantes({ apiKey: 'x', appId: '', projectId: undefined })).toEqual(['appId', 'projectId']);
  });
  it('acepta una configuración completa', () => {
    expect(variablesFaltantes({ apiKey: 'x', appId: 'y' })).toEqual([]);
  });
});

describe('mensajes de error de autenticación', () => {
  it('traduce credenciales incorrectas', () => {
    expect(mensajeErrorAuth('auth/invalid-credential')).toBe('Email o contraseña incorrectos.');
  });
});

describe('navegación móvil', () => {
  it('muestra los cuatro módulos y redirige a Mapa por defecto', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Rutas />
      </MemoryRouter>,
    );
    for (const nombre of ['Mapa', 'Instaladoras', 'Constructoras', 'Obras']) {
      expect(screen.getByRole('link', { name: new RegExp(nombre) })).toBeInTheDocument();
    }
    expect(await screen.findByRole('heading', { name: 'Mapa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mi ubicación/ })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Buscar empresa, obra o municipio' })).toBeInTheDocument();
    // Ya no hay datos de prueba: el mapa solo cuenta las empresas con ubicación verificada.
    expect(screen.queryByText(/DATOS DE PRUEBA/)).not.toBeInTheDocument();
    expect(screen.getByText('1 en el mapa')).toBeInTheDocument();
    // El detalle está en el panel de filtros.
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    expect(screen.getByText(/1 instaladoras · 0 constructoras · 0 obras en el mapa/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 sin ubicación verificada' })).toHaveAttribute('href', '/empresas?filtro=sin-ubicacion');
  });

  it('abre el módulo Instaladoras con el listado completo', async () => {
    render(
      <MemoryRouter initialEntries={['/empresas']}>
        <Rutas />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Instaladoras' })).toBeInTheDocument();
    expect(screen.getByText('PRUEBA Sin ubicación')).toBeInTheDocument();
  });

  it('abre el módulo Licitaciones', () => {
    render(
      <MemoryRouter initialEntries={['/licitaciones']}>
        <Rutas />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Licitaciones' })).toBeInTheDocument();
  });
});
