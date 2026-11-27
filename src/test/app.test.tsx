import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { variablesFaltantes } from '../firebase/config';
import { mensajeErrorAuth } from '../auth/mensajesError';
import { Rutas } from '../App';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ usuario: { email: 'prueba@ejemplo.com' }, cargando: false, entrar: vi.fn(), salir: vi.fn() }),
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
  it('muestra los cuatro módulos y redirige a Mapa por defecto', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Rutas />
      </MemoryRouter>,
    );
    for (const nombre of ['Mapa', 'Empresas', 'Licitaciones', 'Seguimiento']) {
      expect(screen.getByRole('link', { name: new RegExp(nombre) })).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { name: 'Mapa' })).toBeInTheDocument();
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
