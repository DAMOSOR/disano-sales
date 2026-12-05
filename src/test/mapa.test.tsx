import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  buscarEmpresas,
  enlaceBuscarDireccion,
  enlaceBuscarEmpresa,
  nombreSinFormaJuridica,
  enlaceComoLlegar,
  enlaceGoogleMaps,
  enlaceTelefono,
  enlaceWeb,
  normalizar,
} from '../mapa/busqueda';
import { dentroDelAmbito } from '../mapa/ambito';
import { provinciaDe } from '../mapa/provincia';
import { mensajeErrorGps } from '../mapa/geolocalizacion';
import { FichaEmpresa } from '../mapa/FichaEmpresa';
import type { Empresa } from '../empresas/tipos';

afterEach(cleanup);

describe('provincia de una empresa', () => {
  it('por código postal y, si falta, por el texto', async () => {
    const { provinciaDe } = await import('../mapa/provincia');
    expect(provinciaDe({ cp: '46004' })).toBe('Valencia');
    expect(provinciaDe({ cp: '12001', provincia: 'Valencia' })).toBe('Castellón');
    expect(provinciaDe({ provincia: 'CASTELLÓN' })).toBe('Castellón');
    expect(provinciaDe({ provincia: 'València/Valencia' })).toBe('Valencia');
    expect(provinciaDe({})).toBeUndefined();
  });
});

// Datos ficticios solo para las pruebas automáticas.
const FICTICIAS: Empresa[] = [
  { id: 't1', nombre: 'PRUEBA Electro Kappa', municipio: 'Castelló de la Plana', lat: 39.98, lng: -0.05, prueba: true },
  { id: 't2', nombre: 'PRUEBA Instalaciones Lambda', municipio: 'Castelló de la Plana', prueba: true },
  { id: 't3', nombre: 'PRUEBA Electro Delta', municipio: 'València', lat: 39.47, lng: -0.37, prueba: true },
  { id: 't4', nombre: 'PRUEBA Montajes Gamma', municipio: 'Gandia', prueba: true },
];

const renderFicha = (empresa: Empresa, extra: Partial<Parameters<typeof FichaEmpresa>[0]> = {}) =>
  render(
    <MemoryRouter>
      <FichaEmpresa empresa={empresa} onCerrar={() => {}} {...extra} />
    </MemoryRouter>,
  );

describe('búsqueda de empresas', () => {
  it('ignora tildes y mayúsculas', () => {
    expect(normalizar('  Castellón ')).toBe('castellon');
  });
  it('encuentra por municipio sin tildes', () => {
    expect(buscarEmpresas(FICTICIAS, 'castello').map((e) => e.id)).toEqual(['t1', 't2']);
    expect(buscarEmpresas(FICTICIAS, 'valencia').map((e) => e.id)).toEqual(['t3']);
  });
  it('encuentra por nombre y combina palabras', () => {
    expect(buscarEmpresas(FICTICIAS, 'electro castello').map((e) => e.id)).toEqual(['t1']);
  });
  it('sin texto devuelve todas', () => {
    expect(buscarEmpresas(FICTICIAS, '   ')).toHaveLength(FICTICIAS.length);
  });
});

describe('ámbito geográfico', () => {
  it('reconoce puntos dentro y fuera', () => {
    expect(dentroDelAmbito(39.47, -0.37)).toBe(true); // Valencia
    expect(dentroDelAmbito(40.42, -3.7)).toBe(false); // Madrid
    expect(dentroDelAmbito(38.99, -1.86)).toBe(true); // Albacete
    expect(dentroDelAmbito(38.96, -2.75)).toBe(true); // Ossa de Montiel (oeste de Albacete)
  });
  it('Albacete es una provincia más', () => {
    expect(provinciaDe({ cp: '02001' })).toBe('Albacete');
    expect(provinciaDe({ provincia: 'Albacete' })).toBe('Albacete');
    expect(buscarEmpresas([{ nombre: 'PRUEBA A', provincia: 'Albacete' }, { nombre: 'PRUEBA B', cp: '46001' }], 'albacete').map((e) => e.nombre)).toEqual(['PRUEBA A']);
  });
});

describe('enlaces', () => {
  it('Google Maps con coordenadas y ruta', () => {
    expect(enlaceGoogleMaps(39.5, -0.4)).toBe('https://www.google.com/maps/search/?api=1&query=39.5,-0.4');
    expect(enlaceComoLlegar(39.5, -0.4)).toBe('https://www.google.com/maps/dir/?api=1&destination=39.5,-0.4');
  });
  it('búsqueda de dirección escrita', () => {
    expect(enlaceBuscarDireccion(['C/ Mayor, 1', undefined, 'Onda'])).toBe(
      'https://www.google.com/maps/search/?api=1&query=C%2F%20Mayor%2C%201%2C%20Onda',
    );
  });
  it('búsqueda de una empresa por su nombre, sin la forma jurídica', () => {
    expect(nombreSinFormaJuridica('ELECTRICAS INMATEC ALBACETE SL')).toBe('ELECTRICAS INMATEC ALBACETE');
    expect(nombreSinFormaJuridica('ENERGIZAT S.XXI SOCIEDAD LIMITADA.')).toBe('ENERGIZAT S.XXI');
    expect(nombreSinFormaJuridica('SOLAR WORLD STAIN SL.')).toBe('SOLAR WORLD STAIN');
    expect(nombreSinFormaJuridica('ELEVACIONES ALBACETE SLL')).toBe('ELEVACIONES ALBACETE');
    expect(nombreSinFormaJuridica('INSTALACIONES MUÑOZ, C.B.')).toBe('INSTALACIONES MUÑOZ');
    expect(nombreSinFormaJuridica('SL')).toBe('SL');
    expect(enlaceBuscarEmpresa({ nombre: 'FEREDU ELECTRICISTAS SOCIEDAD LIMITADA', provincia: 'Albacete' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=FEREDU%20ELECTRICISTAS%2C%20Albacete',
    );
  });
  it('teléfono sin espacios y web con protocolo', () => {
    expect(enlaceTelefono('961 23 45-67')).toBe('tel:961234567');
    expect(enlaceWeb('www.ejemplo.es')).toBe('https://www.ejemplo.es');
    expect(enlaceWeb('http://ejemplo.es')).toBe('http://ejemplo.es');
  });
});

describe('GPS', () => {
  it('explica el permiso denegado', () => {
    expect(mensajeErrorGps(1)).toMatch(/Permiso de ubicación denegado/);
  });
});

describe('ficha de empresa', () => {
  it('con ubicación: muestra datos disponibles y «Cómo llegar»', () => {
    const onCerrar = vi.fn();
    render(
      <MemoryRouter>
        <FichaEmpresa
          empresa={{ id: 'x', nombre: 'PRUEBA X', municipio: 'Gandia', cp: '46700', lat: 38.9, lng: -0.18 }}
          km={1.234}
          onCerrar={onCerrar}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'PRUEBA X' })).toBeInTheDocument();
    expect(screen.getByText('46700 Gandia')).toBeInTheDocument();
    expect(screen.queryByText('Teléfono')).not.toBeInTheDocument();
    expect(screen.getByText('1,2 km en línea recta')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cómo llegar (Google Maps)' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=38.9,-0.18',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar ficha' }));
    expect(onCerrar).toHaveBeenCalled();
  });

  it('sin ubicación: avisa y ofrece buscar la dirección escrita', () => {
    renderFicha({ id: 'y', nombre: 'PRUEBA Y', direccion: 'C/ Mayor, 1', municipio: 'Onda', telefono: '000 000 001' });
    expect(screen.getByText(/no aparece en el mapa/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Cómo llegar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buscar la dirección en Google Maps' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '000 000 001' })).toHaveAttribute('href', 'tel:000000001');
  });

  it('marca los posibles duplicados', () => {
    renderFicha({ id: 'z', nombre: 'PRUEBA Z', duplicado: { estado: 'PROBABLE', con: ['otra'] } });
    expect(screen.getByText(/duplicado \(probable\)/)).toBeInTheDocument();
  });

  it('desde el listado ofrece «Ver en el mapa»', () => {
    renderFicha({ id: 'aselec-1', nombre: 'PRUEBA M', lat: 39, lng: -0.5 }, { enlaceMapa: true });
    expect(screen.getByRole('link', { name: 'Ver en el mapa' })).toHaveAttribute('href', '/mapa?empresa=aselec-1');
  });
});

describe('búsqueda por provincia', () => {
  const lista = [
    { id: 'a', nombre: 'PRUEBA Elec Vila', municipio: 'Vila-real', cp: '12540' },
    { id: 'b', nombre: 'PRUEBA Elec Capital', municipio: 'Castelló de la Plana', cp: '12001' },
    { id: 'c', nombre: 'PRUEBA Elec Gandia', municipio: 'Gandia', cp: '46700' },
  ];
  it('«castellón» o «castelló» encuentran todas las de la provincia de Castellón', () => {
    expect(buscarEmpresas(lista, 'castellón').map((e) => e.id)).toEqual(['a', 'b']);
    expect(buscarEmpresas(lista, 'castelló').map((e) => e.id)).toEqual(['a', 'b']);
    expect(buscarEmpresas(lista, 'valencia').map((e) => e.id)).toEqual(['c']);
    expect(buscarEmpresas(lista, 'elec valencia').map((e) => e.id)).toEqual(['c']);
  });
});
