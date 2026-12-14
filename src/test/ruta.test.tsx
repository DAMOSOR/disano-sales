import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { enlacesGoogleMaps, guardarRuta, leerRuta, ordenarPorCercania, type Parada } from '../ruta/ruta';
import { BotonRuta } from '../ruta/BotonRuta';
import { BotonDictar, unirDictado } from '../comercial/componentes/BotonDictar';
import { centroMunicipio, sugerirRuta, type DatosSugerencia, type OpcionesSugerencia } from '../ruta/sugerencia';

// ---------- Datos ficticios solo para pruebas ----------
const vipFalso = vi.hoisted(() => ({ activo: false }));
vi.mock('../comercial/ComercialContext', () => ({
  useComercial: () => ({
    obras: [{ id: 'o1', nombre: 'PRUEBA Obra Lejana', municipio: 'Castelló', ubicacion: { lat: 39.98, lng: -0.05, origen: 'x' }, constructoraIds: ['c1'], instaladoraIds: ['i2'], jefeObraIds: [] }],
    constructoras: [{ id: 'c1', nombre: 'PRUEBA Constructora Uno', vip: vipFalso.activo }],
    recordatorios: [],
  }),
  useComercialOpcional: () => null,
}));
vi.mock('../empresas/EmpresasContext', () => ({
  useEmpresas: () => ({ empresas: [{ id: 'i1', nombre: 'PRUEBA Instaladora Cerca', municipio: 'València', lat: 39.47, lng: -0.37, vip: vipFalso.activo }, { id: 'i2', nombre: 'PRUEBA Instaladora Sin Mapa' }] }),
}));
const notasFalsas = vi.hoisted(() => ({ mapa: new Map<string, number>() }));
vi.mock('../comercial/repositorio', () => ({ fechasUltimaNota: async () => notasFalsas.mapa }));
const visitasFalsas = vi.hoisted(() => ({ registradas: [] as Array<{ id: string; tipo: string; entidadId: string }>, anuladas: [] as string[] }));
vi.mock('../ruta/visitas', () => ({
  registrarVisita: (p: { tipo: string; id: string }) => {
    const id = `v${visitasFalsas.registradas.length + 1}`;
    visitasFalsas.registradas.push({ id, tipo: p.tipo, entidadId: p.id });
    return { id, guardada: Promise.resolve() };
  },
  anularVisita: async (id: string) => void visitasFalsas.anuladas.push(id),
}));
vi.mock('../mapa/geolocalizacion', () => ({ obtenerPosicion: async () => ({ lat: 39.47, lng: -0.376, precision: 10 }) }));

import RutaPage from '../pages/RutaPage';

const p = (id: string, lat: number, lng: number, extra: Partial<Parada> = {}): Parada => ({ id, tipo: 'obra', nombre: `PRUEBA ${id}`, lat, lng, ...extra });

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  guardarRuta([]);
  vipFalso.activo = false;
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
    fireEvent.click(screen.getByRole('button', { name: 'Añadir a la ruta' }));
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
    expect(within(paradas[0]).getByText('PRUEBA Constructora Uno')).toBeInTheDocument();
    expect(within(paradas[0]).getByText('PRUEBA Instaladora Sin Mapa')).toBeInTheDocument();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Ordenar por cercanía/ })));
    paradas = screen.getAllByRole('listitem', { name: /^Parada/ });
    expect(paradas[0]).toHaveAccessibleName('Parada 1: PRUEBA Instaladora Cerca');
    expect(within(paradas[0]).getByRole('link', { name: /PRUEBA Instaladora Cerca/ })).toHaveAttribute('href', '/instaladoras/i1');

    visitasFalsas.registradas = [];
    visitasFalsas.anuladas = [];
    fireEvent.click(within(paradas[0]).getByRole('button', { name: 'Visitada' }));
    // Se guarda la visita para las estadísticas; «Pendiente» la quita y al volver a marcar se guarda otra.
    expect(visitasFalsas.registradas).toEqual([{ id: 'v1', tipo: 'instaladora', entidadId: 'i1' }]);
    expect(leerRuta()[0]).toMatchObject({ hecha: true, visitaId: 'v1' });
    fireEvent.click(within(screen.getAllByRole('listitem', { name: /^Parada/ })[0]).getByRole('button', { name: 'Pendiente' }));
    expect(visitasFalsas.anuladas).toEqual(['v1']);
    fireEvent.click(within(screen.getAllByRole('listitem', { name: /^Parada/ })[0]).getByRole('button', { name: 'Visitada' }));
    expect(visitasFalsas.registradas.map((v) => v.id)).toEqual(['v1', 'v2']);
    const maps = screen.getByRole('link', { name: 'Abrir en Google Maps' });
    expect(new URL(maps.getAttribute('href')!).searchParams.get('destination')).toBe('39.98,-0.05');
    expect(screen.getByText(/1 parada pendiente · 1 visitadas/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Vaciar ruta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, vaciar' }));
    expect(leerRuta()).toEqual([]);
    // Vaciar la ruta no borra las visitas ya hechas.
    expect(visitasFalsas.anuladas).toEqual(['v1']);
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
      fireEvent.click(screen.getByRole('button', { name: 'Dictar' }));
      expect(instancias[0].lang).toBe('es-ES');
      expect(screen.getByRole('button', { name: 'Parar dictado' })).toBeInTheDocument();
      act(() => instancias[0].onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'llamar al jefe de obra' } }] }));
      expect(onTexto).toHaveBeenCalledWith('Obra visitada. Llamar al jefe de obra');
      act(() => fireEvent.click(screen.getByRole('button', { name: 'Parar dictado' })));
      expect(screen.getByRole('button', { name: 'Dictar' })).toBeInTheDocument();
    } finally {
      delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    }
  });
});

describe('ruta sugerida: cálculo', () => {
  const AHORA = new Date('2026-12-03T10:00:00');
  const MES = 30 * 24 * 60 * 60 * 1000;
  const valencia = { lat: 39.47, lng: -0.37 };
  const base = (extra: Partial<DatosSugerencia> = {}): DatosSugerencia => ({
    candidatas: [
      p('obra-a', 39.5, -0.4, { municipio: 'Paterna' }),
      { ...p('inst-a', 39.505, -0.405), tipo: 'instaladora', municipio: 'Paterna' },
      { ...p('cons-lejos', 39.98, -0.05), tipo: 'constructora', municipio: 'Castelló' },
      { ...p('suelta', 39.48, -0.38), tipo: 'instaladora', municipio: 'València' },
      p('obra-b', 39.55, -0.45, { municipio: 'Bétera' }),
    ],
    obras: [
      { id: 'obra-a', nombre: 'PRUEBA Obra A', constructoraIds: ['cons-lejos'], instaladoraIds: ['inst-a'] },
      { id: 'obra-b', nombre: 'PRUEBA Obra B', constructoraIds: [], instaladoraIds: [] },
    ],
    recordatorios: [],
    // Todas con una nota reciente salvo que la prueba diga otra cosa.
    ultimaNota: new Map(['obra:obra-a', 'instaladora:inst-a', 'constructora:cons-lejos', 'instaladora:suelta', 'obra:obra-b'].map((k) => [k, AHORA.getTime()])),
    ...extra,
  });
  const op = (extra: Partial<OpcionesSugerencia> = {}): OpcionesSugerencia => ({
    salida: valencia,
    radioKm: 25,
    paradas: 6,
    prioridades: { recordatorios: true, sinNotas: true, vinculadas: true },
    ahora: AHORA,
    ...extra,
  });
  const claves = (xs: Array<{ tipo: string; id: string }>) => xs.map((x) => `${x.tipo}:${x.id}`);

  it('solo dentro del radio, incluidas las empresas sueltas, y ordenadas por cercanía', () => {
    const r = sugerirRuta(base(), op());
    expect(claves(r)).toEqual(['instaladora:suelta', 'obra:obra-a', 'instaladora:inst-a', 'obra:obra-b']);
    expect(claves(sugerirRuta(base(), op({ radioKm: null })))).toContain('constructora:cons-lejos');
  });

  it('da prioridad a los recordatorios que tocan y a los próximos, con su motivo', () => {
    const datos = base({
      recordatorios: [
        { id: 'r1', entidadTipo: 'obra', entidadId: 'obra-b', mensaje: 'x', fecha: '2026-12-03T09:00' },
        { id: 'r2', entidadTipo: 'instaladora', entidadId: 'suelta', mensaje: 'x', fecha: '2026-12-04T10:00' },
        { id: 'r3', entidadTipo: 'obra', entidadId: 'obra-a', mensaje: 'x', fecha: '2026-12-01T09:00', hecho: true },
      ],
    });
    const r = sugerirRuta(datos, op({ paradas: 2 }));
    expect(claves(r).sort()).toEqual(['instaladora:suelta', 'obra:obra-b']);
    expect(r.find((x) => x.id === 'obra-b')!.motivos).toEqual([{ tipo: 'toca', texto: 'Recordatorio: ya toca' }]);
    expect(r.find((x) => x.id === 'suelta')!.motivos[0].texto).toMatch(/^Recordatorio mañana 10:00/);
  });

  it('una obra trae a sus empresas cercanas (no las lejanas) y dice por qué', () => {
    const datos = base({ ultimaNota: new Map([['obra:obra-a', AHORA.getTime() - 5 * MES]]) });
    const r = sugerirRuta(datos, op({ paradas: 2, prioridades: { recordatorios: true, sinNotas: true, vinculadas: true }, radioKm: null }));
    // obra-a puntúa por «hace 5 meses»; el resto «sin notas todavía» pesa menos que obra-a + vínculo.
    expect(claves(r).sort()).toEqual(['instaladora:inst-a', 'obra:obra-a']);
    expect(r.find((x) => x.id === 'obra-a')!.motivos).toContainEqual({ tipo: 'sin-notas', texto: 'Última nota hace 5 meses' });
    expect(r.find((x) => x.id === 'inst-a')!.motivos).toContainEqual({ tipo: 'vinculada', texto: 'Trabaja en «PRUEBA Obra A»' });
    expect(claves(r)).not.toContain('constructora:cons-lejos');
  });

  it('sin notas nunca: lo dice; y se pueden excluir paradas ya descartadas', () => {
    const r = sugerirRuta(base({ ultimaNota: new Map() }), op({ excluir: new Set(['instaladora:suelta']) }));
    expect(claves(r)).not.toContain('instaladora:suelta');
    expect(r[0].motivos).toContainEqual({ tipo: 'sin-notas', texto: 'Sin notas todavía' });
  });

  it('por tipo de ruta: solo obras, instaladoras o constructoras, con o sin obra', () => {
    const r = (tipo: OpcionesSugerencia['tipo']) => sugerirRuta(base(), op({ tipo, radioKm: 250 }));
    expect(claves(r('obras')).sort()).toEqual(['obra:obra-a', 'obra:obra-b']);
    expect(claves(r('instaladoras')).sort()).toEqual(['instaladora:inst-a', 'instaladora:suelta']);
    expect(claves(r('instaladoras-obra'))).toEqual(['instaladora:inst-a']);
    expect(r('instaladoras-obra')[0].motivos).toEqual([{ tipo: 'vinculada', texto: 'Trabaja en «PRUEBA Obra A»' }]);
    expect(claves(r('constructoras'))).toEqual(['constructora:cons-lejos']);
    expect(r('constructoras-obra')[0].motivos).toEqual([{ tipo: 'vinculada', texto: 'Construye «PRUEBA Obra A»' }]);
    expect(sugerirRuta({ ...base(), obras: [] }, op({ tipo: 'constructoras-obra', radioKm: 250 }))).toEqual([]);
  });

  it('las obras finalizadas o descartadas no se proponen ni cuentan como obra de la empresa', () => {
    const datos = base();
    datos.obras[0].estado = 'FINALIZADA';
    expect(claves(sugerirRuta(datos, op()))).not.toContain('obra:obra-a');
    expect(sugerirRuta(datos, op({ tipo: 'instaladoras-obra' }))).toEqual([]);
  });

  it('centro de un municipio a partir de lo que hay en él', () => {
    expect(centroMunicipio(base().candidatas, 'paterna')).toEqual({ lat: 39.5025, lng: -0.4025 });
    expect(centroMunicipio(base().candidatas, 'Sueca')).toBeNull();
  });
});

describe('ruta sugerida: pantalla', () => {
  const pantalla = () =>
    render(
      <MemoryRouter>
        <RutaPage />
      </MemoryRouter>,
    );

  it('sugiere desde donde estoy, amplía el radio y usa la ruta', async () => {
    notasFalsas.mapa = new Map([['instaladora:i1', Date.now()]]);
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    const panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    // En 25 km solo está la instaladora de València (la obra está en Castelló).
    let sugeridas = within(panel).getAllByRole('listitem', { name: /^Sugerida/ });
    expect(sugeridas.map((x) => x.getAttribute('aria-label'))).toEqual(['Sugerida 1: PRUEBA Instaladora Cerca']);

    fireEvent.change(within(panel).getByLabelText('Radio'), { target: { value: '' } });
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Volver a sugerir' })));
    sugeridas = within(panel).getAllByRole('listitem', { name: /^Sugerida/ });
    expect(sugeridas).toHaveLength(2);
    expect(within(sugeridas[1]).getByText('Sin notas todavía')).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: 'Usar esta ruta' }));
    expect(leerRuta().map((x) => x.id)).toEqual(['i1', 'o1']);
    expect(screen.queryByRole('region', { name: 'Ruta sugerida' })).not.toBeInTheDocument();
  });

  it('con ruta ya hecha: pide confirmar para sustituir, o se añade a la mía; ✕ descarta', async () => {
    guardarRuta([p('mia', 39.4, -0.4)]);
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    const panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    fireEvent.change(within(panel).getByLabelText('Radio'), { target: { value: '' } });
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    fireEvent.click(within(panel).getByRole('button', { name: 'Descartar PRUEBA Obra Lejana' }));
    expect(within(panel).getAllByRole('listitem', { name: /^Sugerida/ })).toHaveLength(1);

    fireEvent.click(within(panel).getByRole('button', { name: 'Usar esta ruta' }));
    expect(within(panel).getByText(/Tu ruta tiene 1 parada/)).toBeInTheDocument();
    expect(leerRuta().map((x) => x.id)).toEqual(['mia']);
    fireEvent.click(within(panel).getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(within(panel).getByRole('button', { name: '+ Añadir a la mía' }));
    expect(leerRuta().map((x) => x.id)).toEqual(['mia', 'i1']);
  });

  it('VIP: corona y etiqueta en la sugerida y en «Tu ruta», también en las empresas de una obra', async () => {
    vipFalso.activo = true;
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    const panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    fireEvent.change(within(panel).getByLabelText('Radio'), { target: { value: '' } });
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    const vip = within(panel).getByRole('listitem', { name: 'Sugerida 1: PRUEBA Instaladora Cerca (VIP)' });
    expect(vip).toHaveClass('parada-vip');
    expect(within(vip).getByText('VIP')).toHaveClass('marca-vip');
    const obra = within(panel).getByRole('listitem', { name: /PRUEBA Obra Lejana/ });
    expect(obra).not.toHaveClass('parada-vip');
    expect(within(obra).getByText('PRUEBA Constructora Uno')).toHaveClass('motivo-vip');
    fireEvent.click(within(panel).getByRole('button', { name: 'Usar esta ruta' }));
    const tuRuta = screen.getByRole('list', { name: 'Paradas' });
    expect(within(tuRuta).getByRole('listitem', { name: 'Parada 1: PRUEBA Instaladora Cerca (VIP)' })).toHaveClass('parada-vip');
    expect(within(tuRuta).getByRole('listitem', { name: 'Parada 2: PRUEBA Obra Lejana' })).not.toHaveClass('parada-vip');
  });

  it('al entrar en una ficha y volver atrás, la ruta sugerida sigue ahí', async () => {
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    let panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Obras' }));
    await act(async () => fireEvent.change(within(panel).getByLabelText('Radio'), { target: { value: '' } }));
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    fireEvent.click(within(panel).getByRole('link', { name: /PRUEBA Obra Lejana/ }));
    // Se sale de la pantalla (ficha) y se vuelve: la página se monta de nuevo.
    cleanup();
    pantalla();
    panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    expect(within(panel).getAllByRole('listitem', { name: /^Sugerida/ }).map((x) => x.getAttribute('aria-label'))).toEqual(['Sugerida 1: PRUEBA Obra Lejana']);
    expect(within(panel).getByRole('button', { name: 'Obras' })).toHaveAttribute('aria-pressed', 'true');
    // Al terminar, ya no se recuerda.
    fireEvent.click(within(panel).getByRole('button', { name: 'Usar esta ruta' }));
    cleanup();
    pantalla();
    expect(screen.queryByRole('region', { name: 'Ruta sugerida' })).not.toBeInTheDocument();
  });

  it('«Solo VIP»: solo clientes VIP, eligiendo instaladoras, constructoras o ambas', async () => {
    vipFalso.activo = true;
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    const panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    fireEvent.change(within(panel).getByLabelText('Radio'), { target: { value: '' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Solo VIP' }));
    const tipos = within(panel).getByRole('group', { name: 'Tipo de ruta' });
    expect(within(tipos).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['Ambas', 'Instaladoras', 'Constructoras']);
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    const nombres = () => within(panel).getAllByRole('listitem', { name: /^Sugerida/ }).map((x) => x.getAttribute('aria-label'));
    expect(nombres().length).toBeGreaterThan(0);
    expect(nombres().every((n) => n?.endsWith('(VIP)'))).toBe(true);
    expect(nombres()).not.toContainEqual(expect.stringMatching(/Obra/));
    fireEvent.click(within(tipos).getByRole('button', { name: 'Instaladoras' }));
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    expect(nombres()).toEqual(['Sugerida 1: PRUEBA Instaladora Cerca (VIP)']);
  });

  it('«Solo VIP» sin clientes VIP: avisa y no inventa paradas', async () => {
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    const panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    fireEvent.change(within(panel).getByLabelText('Radio'), { target: { value: '' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Solo VIP' }));
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    expect(within(panel).getByRole('alert')).toHaveTextContent('No hay clientes VIP con ubicación en ese radio');
    expect(within(panel).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('se elige el tipo de ruta y el radio llega a 250 km', async () => {
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    const panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    fireEvent.change(within(panel).getByLabelText('Radio'), { target: { value: '250' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Obras' }));
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    expect(within(panel).getAllByRole('listitem', { name: /^Sugerida/ }).map((x) => x.getAttribute('aria-label'))).toEqual(['Sugerida 1: PRUEBA Obra Lejana']);
    // La obra dice qué empresas la llevan, aunque no estén en el mapa.
    expect(within(panel).getByText('PRUEBA Constructora Uno')).toBeInTheDocument();
    expect(within(panel).getByText('PRUEBA Instaladora Sin Mapa')).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: 'Instaladoras con obra' }));
    expect(within(panel).queryByRole('listitem', { name: /^Sugerida/ })).not.toBeInTheDocument();
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    expect(within(panel).getByRole('alert')).toHaveTextContent('No hay instaladoras con obra con ubicación');
  });

  it('desde un municipio: hay que elegirlo', async () => {
    pantalla();
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir ruta' }));
    const panel = screen.getByRole('region', { name: 'Ruta sugerida' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Un municipio' }));
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    expect(within(panel).getByRole('alert')).toHaveTextContent('Elige el municipio de salida.');
    fireEvent.change(within(panel).getByLabelText('Municipio de salida'), { target: { value: 'Castelló' } });
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Sugerir ruta' })));
    expect(within(panel).getAllByRole('listitem', { name: /^Sugerida/ })[0]).toHaveAccessibleName('Sugerida 1: PRUEBA Obra Lejana');
  });
});
