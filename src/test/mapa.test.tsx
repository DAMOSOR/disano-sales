import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { buscarEmpresas, enlaceGoogleMaps, enlaceTelefono, normalizar } from '../mapa/busqueda';
import { dentroDelAmbito } from '../mapa/ambito';
import { EMPRESAS_PRUEBA } from '../mapa/datosPrueba';
import { mensajeErrorGps } from '../mapa/geolocalizacion';
import { FichaEmpresa } from '../mapa/FichaEmpresa';

afterEach(cleanup);

describe('búsqueda de empresas', () => {
  it('ignora tildes y mayúsculas', () => {
    expect(normalizar('  Castellón ')).toBe('castellon');
  });

  it('encuentra por municipio', () => {
    const r = buscarEmpresas(EMPRESAS_PRUEBA, 'castellon');
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((e) => e.municipio === 'Castellón de la Plana')).toBe(true);
  });

  it('encuentra por nombre y combina palabras', () => {
    expect(buscarEmpresas(EMPRESAS_PRUEBA, 'kappa').map((e) => e.nombre)).toEqual(['PRUEBA Electro Kappa']);
    expect(buscarEmpresas(EMPRESAS_PRUEBA, 'electro valencia').map((e) => e.nombre)).toEqual(['PRUEBA Electro Delta']);
  });

  it('sin texto devuelve todas', () => {
    expect(buscarEmpresas(EMPRESAS_PRUEBA, '   ')).toHaveLength(EMPRESAS_PRUEBA.length);
  });
});

describe('datos de prueba', () => {
  it('están todos marcados como prueba y dentro de Valencia/Castellón', () => {
    for (const e of EMPRESAS_PRUEBA) {
      expect(e.prueba).toBe(true);
      expect(e.nombre.startsWith('PRUEBA')).toBe(true);
      expect(dentroDelAmbito(e.lat, e.lng)).toBe(true);
    }
  });

  it('tienen identificadores únicos', () => {
    expect(new Set(EMPRESAS_PRUEBA.map((e) => e.id)).size).toBe(EMPRESAS_PRUEBA.length);
  });

  it('hay varias juntas en Valencia ciudad para probar la agrupación', () => {
    expect(EMPRESAS_PRUEBA.filter((e) => e.municipio === 'Valencia').length).toBeGreaterThanOrEqual(5);
  });
});

describe('ámbito geográfico', () => {
  it('reconoce puntos dentro y fuera', () => {
    expect(dentroDelAmbito(39.47, -0.37)).toBe(true); // Valencia
    expect(dentroDelAmbito(40.42, -3.7)).toBe(false); // Madrid
  });
});

describe('enlaces', () => {
  it('Google Maps con coordenadas', () => {
    expect(enlaceGoogleMaps(39.5, -0.4)).toBe('https://www.google.com/maps/search/?api=1&query=39.5,-0.4');
  });
  it('teléfono sin espacios', () => {
    expect(enlaceTelefono('961 23 45-67')).toBe('tel:961234567');
  });
});

describe('GPS', () => {
  it('explica el permiso denegado', () => {
    expect(mensajeErrorGps(1)).toMatch(/Permiso de ubicación denegado/);
  });
});

describe('ficha de empresa', () => {
  it('muestra solo los datos disponibles y el botón de Google Maps', () => {
    const onCerrar = vi.fn();
    render(
      <FichaEmpresa
        empresa={{ id: 'x', nombre: 'PRUEBA X', municipio: 'Gandia', lat: 38.9, lng: -0.18, prueba: true }}
        onCerrar={onCerrar}
      />,
    );
    expect(screen.getByRole('heading', { name: 'PRUEBA X' })).toBeInTheDocument();
    expect(screen.getByText('Gandia')).toBeInTheDocument();
    expect(screen.queryByText('Teléfono')).not.toBeInTheDocument();
    expect(screen.queryByText('Dirección')).not.toBeInTheDocument();
    expect(screen.getByText('Empresa ficticia de prueba')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir en Google Maps' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=38.9,-0.18',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar ficha' }));
    expect(onCerrar).toHaveBeenCalled();
  });

  it('muestra teléfono como enlace de llamada', () => {
    render(
      <FichaEmpresa
        empresa={{ id: 'y', nombre: 'PRUEBA Y', telefono: '000 000 001', direccion: 'Dirección de prueba', lat: 39, lng: -0.5 }}
        onCerrar={() => {}}
      />,
    );
    expect(screen.getByRole('link', { name: '000 000 001' })).toHaveAttribute('href', 'tel:000000001');
    expect(screen.getByText('Dirección de prueba')).toBeInTheDocument();
  });
});
