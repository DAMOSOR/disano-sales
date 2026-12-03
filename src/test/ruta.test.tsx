import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { enlacesGoogleMaps, guardarRuta, leerRuta, ordenarPorCercania, type Parada } from '../ruta/ruta';
import { BotonRuta } from '../ruta/BotonRuta';
import { BotonDictar, unirDictado } from '../comercial/componentes/BotonDictar';

// ---------- Datos ficticios solo para pruebas ----------
vi.mock('../comercial/ComercialContext', () => ({
  useComercial: () => ({
    obras: [{ id: 'o1', nombre: 'PRUEBA Obra Lejana', municipio: 'Castelló', ubicacion: { lat: 39.98, lng: -0.05, origen: 'x' }, constructoraIds: [], instaladoraIds: [], jefeObraIds: [] }],
    constructoras: [],
    recordatorios: [],
  }),
  useComercialOpcional: () => null,
}));
vi.mock('../empresas/EmpresasContext', () => ({
  useEmpresas: () => ({ empresas: [{ id: 'i1', nombre: 'PRUEBA Instaladora Cerca', municipio: 'València', lat: 39.47, lng: -0.37 }] }),
}));
vi.mock('../mapa/geolocalizacion', () => ({ obtenerPosicion: async () => ({ lat: 39.47, lng: -0.376, precision: 10 }) }));

import RutaPage from '../pages/RutaPage';

const p = (id: string, lat: number, lng: number, extra: Partial<Parada> = {}): Parada => ({ id, tipo: 'obra', nombre: `PRUEBA ${id}`, lat, lng, ...extra });

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  guardarRuta([]);
});

describe('ruta del día: cálculo', () => {
  it('ordena yendo siempre a la más cercana; las visitadas quedan delante', () => {
    const salida = { lat: 39.47, lng: -0.37 }; // València
    const lista = [p('castellon', 39.98, -0.05), p('hecha', 39.0, -0.5, { hecha: true }), p('sagunto', 39.68, -0.27), p('valencia', 39.48, -0.37)];
    expect(ordenarPorCercania(lista, salida).map((x) => x.id)).toEqual(['hecha', 'valencia', 'sagunto', 'castellon']);
  });

  it('enlace de Google Maps con paradas intermedias en orden, sin las visitadas', () => {
    const [url] = enlacesGoogleMaps([p('a', 39.1, -0.1), p('b', 39.2, -0.2, { hecha: true }), p('c', 39.3, -0.3)]);
    const u = new URL(url);
    expect(u.searchParams.get('destination')).toBe('39.3,-0.3');
    expect(u.searchParams.get('waypoints')).toBe('39.1,-0.1');
    expect(u.searchParams.get('origin')).toBeNull(); // sale desde donde estés
  });

  it('más de 10 paradas: se parte en tramos y el segundo sale de la última del primero', () => {
    const lista = Array.from({ length: 12 }, (_, i) => p(`p${i}`, 39 + i / 100, -0.3));
    const tramos = enlacesGoogleMaps(lista);
    expect(tramos).toHaveLength(2);
    expect(new URL(tramos[0]).searchParams.get('waypoints')!.split('|')).toHaveLength(9);
    expect(new URL(tramos[1]).searchParams.get('origin')).toBe('39.09,-0.3');
  });

  it('se guarda en el móvil', () => {
    guardarRuta([p('a', 39, -0.3)]);
    expect(leerRuta().map((x) => x.id)).toEqual(['a']);
  });
});

describe('ruta del día: pantallas', () => {
  it('el botón de la ficha añade y quita la parada', () => {
    render(<BotonRuta parada={p('o1', 39.98, -0.05)} />);
    fireEvent.click(screen.getByRole('button', { name: '🧭 Añadir a la ruta' }));
    expect(leerRuta().map((x) => x.id)).toEqual(['o1']);
    fireEvent.click(screen.getByRole('button', { name: /En la ruta \(1\) · quitar/ }));
    expect(leerRuta()).toEqual([]);
  });

  it('añadir paradas, ordenar desde donde estoy, marcar visitada y abrir Google Maps', async () => {
    render(
      <MemoryRouter>
        <RutaPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Aún no hay paradas/)).toBeInTheDocument();
    const anadir = (texto: string, nombre: RegExp) => {
      fireEvent.change(screen.getByLabelText('Añadir parada (obra, constructora o instaladora)'), { target: { value: texto } });
      fireEvent.click(screen.getByRole('button', { name: nombre }));
    };
    anadir('lejana', /PRUEBA Obra Lejana/);
    anadir('cerca', /PRUEBA Instaladora Cerca/);
    let paradas = screen.getAllByRole('listitem', { name: /^Parada/ });
    expect(paradas[0]).toHaveAccessibleName('Parada 1: PRUEBA Obra Lejana');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Ordenar por cercanía/ })));
    paradas = screen.getAllByRole('listitem', { name: /^Parada/ });
    expect(paradas[0]).toHaveAccessibleName('Parada 1: PRUEBA Instaladora Cerca');
    expect(within(paradas[0]).getByRole('link', { name: /PRUEBA Instaladora Cerca/ })).toHaveAttribute('href', '/instaladoras/i1');

    fireEvent.click(within(paradas[0]).getByRole('button', { name: '✓ Visitada' }));
    const maps = screen.getByRole('link', { name: '▶ Abrir en Google Maps' });
    expect(new URL(maps.getAttribute('href')!).searchParams.get('destination')).toBe('39.98,-0.05');
    expect(screen.getByText(/1 parada pendiente · 1 visitadas/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Vaciar ruta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, vaciar' }));
    expect(leerRuta()).toEqual([]);
  });
});

describe('dictado por voz', () => {
  it('une el texto dictado con mayúscula al empezar frase', () => {
    expect(unirDictado('', 'hablar con juan')).toBe('Hablar con juan');
    expect(unirDictado('Visita hecha.', 'llamar el lunes')).toBe('Visita hecha. Llamar el lunes');
    expect(unirDictado('Pedir planos', 'del garaje')).toBe('Pedir planos del garaje');
  });

  it('sin dictado en el navegador no se muestra el botón', () => {
    render(<BotonDictar texto="" onTexto={() => {}} />);
    expect(screen.queryByRole('button', { name: /Dictar/ })).not.toBeInTheDocument();
  });

  it('con dictado: escucha en español y añade lo reconocido al texto', () => {
    const instancias: Array<{ lang: string; onresult: (e: unknown) => void; onend: () => void; start: () => void; stop: () => void }> = [];
    class Falso {
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror = null;
      onend: (() => void) | null = null;
      constructor() {
        instancias.push(this as never);
      }
      start() {}
      stop() {
        this.onend?.();
      }
    }
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = Falso;
    const onTexto = vi.fn();
    try {
      render(<BotonDictar texto="Obra visitada." onTexto={onTexto} />);
      fireEvent.click(screen.getByRole('button', { name: '🎤 Dictar' }));
      expect(instancias[0].lang).toBe('es-ES');
      expect(screen.getByRole('button', { name: '⏹ Parar dictado' })).toBeInTheDocument();
      act(() => instancias[0].onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'llamar al jefe de obra' } }] }));
      expect(onTexto).toHaveBeenCalledWith('Obra visitada. Llamar al jefe de obra');
      act(() => fireEvent.click(screen.getByRole('button', { name: '⏹ Parar dictado' })));
      expect(screen.getByRole('button', { name: '🎤 Dictar' })).toBeInTheDocument();
    } finally {
      delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    }
  });
});
