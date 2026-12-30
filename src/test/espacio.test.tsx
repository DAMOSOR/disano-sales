import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// ---------- Datos ficticios solo para pruebas ----------
const sesion = vi.hoisted(() => ({ uid: 'uid-companero' }));
const falso = vi.hoisted(() => ({ mio: null as unknown, error: false, companeros: [] as unknown[] }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ usuario: { uid: sesion.uid }, salir: async () => {} }) }));
vi.mock('../espacio/usuarios', () => ({
  leerMiEspacio: async () => {
    if (falso.error) throw new Error('sin conexión');
    return falso.mio;
  },
  leerCompaneros: async () => falso.companeros,
}));

import { EspacioProvider, SelectorEspacio } from '../espacio/EspacioContext';
import { activarEspacio, claveLocal, ESPACIO_ADMIN, rutaColeccion, UID_ADMIN, type Espacio } from '../espacio/espacio';
import { provinciaDeCp, separarDireccion } from '../comercial/direccion';
import { validarConstructora } from '../comercial/validacion';
import { dentroDelAmbito } from '../mapa/ambito';
import { buscarEmpresas } from '../mapa/busqueda';
import { guardarRuta } from '../ruta/ruta';

const PEPE: Espacio = { uid: 'uid-companero', nombre: 'PRUEBA Compañero', zona: 'sureste' };
const Ruta = () => <p data-testid="ruta">{rutaColeccion('obras')}</p>;
const abrir = (uid: string) => {
  sesion.uid = uid;
  return render(<EspacioProvider uid={uid}><SelectorEspacio /><Ruta /></EspacioProvider>);
};

beforeEach(() => {
  activarEspacio(ESPACIO_ADMIN);
  localStorage.clear();
  sessionStorage.clear();
  Object.assign(falso, { mio: null, error: false, companeros: [] });
});
afterEach(() => {
  cleanup();
  activarEspacio(ESPACIO_ADMIN);
});

describe('espacios de usuario', () => {
  it('el administrador sigue en las colecciones y claves de siempre', () => {
    expect(rutaColeccion('empresas')).toBe('empresas');
    expect(claveLocal('disano-ruta-del-dia')).toBe('disano-ruta-del-dia');
    abrir(UID_ADMIN);
    expect(screen.getByTestId('ruta')).toHaveTextContent(/^obras$/);
    expect(screen.queryByLabelText('Datos de')).not.toBeInTheDocument();
  });

  it('el compañero entra directamente en su espacio, sin selector ni montar nada antes', async () => {
    falso.mio = PEPE;
    // Aunque en este navegador quedara elegido otro espacio, no se usa.
    sessionStorage.setItem('disano-espacio-elegido', JSON.stringify({ uid: 'otro', nombre: 'Otro', zona: 'levante' }));
    abrir('uid-companero');
    expect(screen.queryByTestId('ruta')).not.toBeInTheDocument();
    expect(await screen.findByTestId('ruta')).toHaveTextContent('usuarios/uid-companero/obras');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('una cuenta sin alta, o un fallo de conexión, no abre los datos del administrador', async () => {
    abrir('uid-extrano');
    expect(await screen.findByRole('alert')).toHaveTextContent('todavía no está dada de alta');
    expect(screen.queryByTestId('ruta')).not.toBeInTheDocument();
    cleanup();
    falso.error = true;
    abrir('uid-companero');
    expect(await screen.findByRole('alert')).toHaveTextContent('Comprueba la conexión');
    expect(screen.queryByTestId('ruta')).not.toBeInTheDocument();
  });

  it('el administrador ve el selector y, dentro del espacio del compañero, un aviso', async () => {
    falso.companeros = [PEPE];
    abrir(UID_ADMIN);
    expect(await screen.findByRole('option', { name: 'PRUEBA Compañero' })).toBeInTheDocument();
    cleanup();
    sessionStorage.setItem('disano-espacio-elegido', JSON.stringify(PEPE));
    abrir(UID_ADMIN);
    expect(screen.getByTestId('ruta')).toHaveTextContent('usuarios/uid-companero/obras');
    expect(screen.getByLabelText('Estás en los datos de')).toHaveValue('uid-companero');
    await screen.findByRole('option', { name: 'PRUEBA Compañero' });
  });

  it('la ruta del día se guarda aparte en el móvil', () => {
    guardarRuta([{ id: 'a', tipo: 'obra', nombre: 'PRUEBA', lat: 39, lng: -0.4 }]);
    activarEspacio(PEPE);
    guardarRuta([]);
    expect(JSON.parse(localStorage.getItem('disano-ruta-del-dia')!)).toHaveLength(1);
    expect(localStorage.getItem('disano-ruta-del-dia:uid-companero')).toBe('[]');
  });
});

describe('zona Alicante y Murcia', () => {
  it('códigos postales, validación, mapa y búsqueda según la zona', () => {
    expect(provinciaDeCp('03001')).toBeUndefined(); // administrador: como siempre
    activarEspacio(PEPE);
    expect(provinciaDeCp('03001')).toBe('Alicante');
    expect(provinciaDeCp('30001')).toBe('Murcia');
    expect(provinciaDeCp('46001')).toBeUndefined();
    expect(validarConstructora({ nombre: 'PRUEBA', provincia: 'Valencia' }).provincia).toBe('Solo Alicante o Murcia.');
    expect(validarConstructora({ nombre: 'PRUEBA', provincia: 'Murcia', cp: '30001' })).toEqual({});
    for (const [lat, lng] of [[38.346, -0.491], [37.984, -1.129], [37.4, -1.58], [38.84, 0.11]]) expect(dentroDelAmbito(lat, lng)).toBe(true);
    expect(dentroDelAmbito(39.47, -0.376)).toBe(false);
    expect(buscarEmpresas([{ nombre: 'PRUEBA', cp: '03001' }, { nombre: 'OTRA', cp: '30001' }], 'alacant')).toHaveLength(1);
  });

  it('entiende direcciones copiadas de Google', () => {
    activarEspacio(PEPE);
    expect(separarDireccion('C. Mayor, 5, 03690 San Vicente del Raspeig, Alicante, España')).toMatchObject({ municipio: 'San Vicente del Raspeig', provincia: 'Alicante' });
    expect(separarDireccion('Gran Vía, 5, 30008 Murcia, España')).toMatchObject({ municipio: 'Murcia', provincia: 'Murcia' });
    expect(separarDireccion('C. Real, 5, 30201 Cartagena, Murcia')).toMatchObject({ municipio: 'Cartagena', provincia: 'Murcia' });
  });
});
