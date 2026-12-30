import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Obra } from '../comercial/tipos';
import type { Empresa } from '../empresas/tipos';
import { clasificadas, inicioPeriodo, obrasPorZona, puntosCalor, resumenVisitas } from '../estadisticas/calculos';
import type { Visita } from '../ruta/visitas';
import { documentoAEmpresa } from '../empresas/convertir';

// ---------- Datos ficticios solo para pruebas ----------
const DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date('2026-12-08T10:00:00');
const obra = (id: string, extra: Partial<Obra>): Obra => ({
  id,
  nombre: `PRUEBA Obra ${id}`,
  constructoraIds: [],
  instaladoraIds: [],
  jefeObraIds: [],
  estado: 'EN EJECUCIÓN',
  fuente: 'prueba',
  ...extra,
});
const OBRAS: Obra[] = [
  obra('v1', { provincia: 'Valencia', municipio: 'Gandia', ubicacion: { lat: 38.97, lng: -0.18, origen: 'x' } }),
  obra('v2', { provincia: 'Valencia', municipio: 'gandía ', estado: 'ADJUDICADA' }),
  obra('v3', { provincia: 'Valencia', municipio: 'Xàtiva', estado: 'FINALIZADA' }),
  obra('a1', { cp: '02001', municipio: 'Albacete' }),
  obra('x1', {}),
];
const EMPRESAS: Empresa[] = [
  { id: 'r1', nombre: 'PRUEBA Ranking Uno', provincia: 'Albacete', rankingSector: 1 },
  { id: 'r2', nombre: 'PRUEBA Ranking Dos', provincia: 'Albacete', rankingSector: 2, vip: true },
  { id: 'r3', nombre: 'PRUEBA Ranking Tres', provincia: 'Albacete', rankingSector: 3 },
  { id: 'v', nombre: 'PRUEBA Valencia', provincia: 'Valencia', lat: 39.47, lng: -0.37 },
];
// r1 con nota hace 10 días; r3 con nota hace 200 días; r2 sin notas.
const NOTAS = new Map([
  ['instaladora:r1', AHORA.getTime() - 10 * DIA],
  ['instaladora:r3', AHORA.getTime() - 200 * DIA],
]);

vi.mock('../empresas/EmpresasContext', () => ({ useEmpresas: () => ({ empresas: EMPRESAS, cargando: false }) }));
vi.mock('../comercial/ComercialContext', () => ({ useComercial: () => ({ constructoras: [], obras: OBRAS, cargando: false }) }));
vi.mock('../comercial/repositorio', () => ({ fechasUltimaNota: async () => NOTAS }));
// 14 dic 2026 es lunes: la semana empieza ese día.
const VISITAS: Visita[] = [
  { id: 'a', tipo: 'instaladora', entidadId: 'r2', nombre: 'PRUEBA Ranking Dos', municipio: 'Albacete', fecha: '2026-12-08T09:30' },
  { id: 'b', tipo: 'instaladora', entidadId: 'r2', nombre: 'PRUEBA Ranking Dos', municipio: 'Albacete', fecha: '2026-11-20T12:00' },
  { id: 'c', tipo: 'obra', entidadId: 'v1', nombre: 'PRUEBA Obra v1', fecha: '2026-12-08T11:00' },
  { id: 'd', tipo: 'constructora', entidadId: 'borrada', nombre: 'PRUEBA Constructora Borrada', fecha: '2026-12-03T10:00' },
];
vi.mock('../ruta/visitas', () => ({ leerVisitas: async () => VISITAS }));
vi.mock('../estadisticas/MapaCalor', () => ({ default: ({ puntos }: { puntos: unknown[] }) => <div data-testid="mapa-calor">{puntos.length} puntos</div> }));

import EstadisticasPage from '../pages/EstadisticasPage';

afterEach(cleanup);

describe('estadísticas: cálculos', () => {
  it('obras por provincia y municipio: agrupa sin distinguir acentos y deduce la provincia por el C.P.', () => {
    const zonas = obrasPorZona(OBRAS, true);
    expect(zonas.map((z) => [z.nombre, z.total])).toEqual([['Valencia', 2], ['Albacete', 1], ['Sin provincia', 1]]);
    expect(zonas[0].municipios.map((m) => [m.nombre, m.total])).toEqual([['Gandia', 2]]);
    expect(zonas[0].porEstado).toEqual({ 'EN EJECUCIÓN': 1, ADJUDICADA: 1 });
    // Con todas, entran las finalizadas.
    expect(obrasPorZona(OBRAS, false)[0].municipios.map((m) => m.nombre)).toEqual(['Gandia', 'Xàtiva']);
  });

  it('mapa de calor: solo lo que tiene ubicación; «Solo VIP» deja fuera las obras', () => {
    const datos = { empresas: EMPRESAS, constructoras: [], obras: OBRAS };
    expect(puntosCalor(datos, new Set(['instaladora', 'obra']), false)).toEqual({ puntos: [[39.47, -0.37], [38.97, -0.18]], sinUbicacion: 6 });
    expect(puntosCalor(datos, new Set(['instaladora', 'obra']), true)).toEqual({ puntos: [], sinUbicacion: 1 });
  });

  it('mejores clasificadas: por puesto, separando las atendidas en el plazo', () => {
    const tres = clasificadas(EMPRESAS, 'Albacete', NOTAS, 3, AHORA);
    expect(tres.sinAtender.map((c) => c.empresa.id)).toEqual(['r2', 'r3']);
    expect(tres.atendidas.map((c) => c.empresa.id)).toEqual(['r1']);
    expect(clasificadas(EMPRESAS, 'Albacete', NOTAS, null, AHORA).sinAtender.map((c) => c.empresa.id)).toEqual(['r2']);
  });

  it('el puesto del ranking se lee de Firestore', () => {
    expect(documentoAEmpresa('x', { nombre: 'PRUEBA', rankingSector: 7 }).rankingSector).toBe(7);
    expect(documentoAEmpresa('x', { nombre: 'PRUEBA' }).rankingSector).toBeUndefined();
  });
});

describe('estadísticas: visitas', () => {
  it('periodos: la semana empieza el lunes, el mes el día 1', () => {
    const domingo = new Date('2026-12-13T20:00:00');
    expect(inicioPeriodo('semana', domingo)).toBe('2026-12-07');
    expect(inicioPeriodo('mes', domingo)).toBe('2026-12-01');
    expect(inicioPeriodo('todo', domingo)).toBeNull();
  });

  it('resumen: por tipo, por empresa (más visitadas primero) y por día', () => {
    const todo = resumenVisitas(VISITAS, 'todo', AHORA);
    expect(todo.total).toBe(4);
    expect(todo.porTipo).toEqual({ obra: 1, constructora: 1, instaladora: 2 });
    expect(todo.visitadas[0]).toMatchObject({ entidadId: 'r2', veces: 2, ultima: '2026-12-08T09:30' });
    expect(todo.dias.map((d) => [d.dia, d.visitas.map((v) => v.id)])).toEqual([
      ['2026-12-08', ['a', 'c']],
      ['2026-12-03', ['d']],
      ['2026-11-20', ['b']],
    ]);
    expect(resumenVisitas(VISITAS, 'mes', AHORA).total).toBe(3);
    expect(resumenVisitas(VISITAS, 'todo', AHORA, 'obra').visitadas.map((v) => v.entidadId)).toEqual(['v1']);
  });
});

describe('estadísticas: pantalla', () => {
  const pantalla = async () => {
    render(
      <MemoryRouter>
        <EstadisticasPage />
      </MemoryRouter>,
    );
    await act(async () => {});
  };

  it('mapa de calor con filtros y obras por zona con sus municipios', async () => {
    await pantalla();
    expect(screen.getByTestId('mapa-calor')).toHaveTextContent('2 puntos');
    fireEvent.click(screen.getByRole('button', { name: 'Solo VIP' }));
    expect(screen.getByRole('button', { name: 'Obras activas' })).toBeDisabled();
    expect(screen.getByTestId('mapa-calor')).toHaveTextContent('0 puntos');

    const zona = screen.getByRole('region', { name: 'Obras por zona' });
    fireEvent.click(within(zona).getByRole('button', { name: 'Albacete: 1 obra' }));
    expect(within(zona).getByRole('list', { name: 'Obras por municipio en Albacete' })).toBeInTheDocument();
    expect(within(zona).getByRole('link', { name: /PRUEBA Obra a1/ })).toHaveAttribute('href', '/obras/a1');
  });

  it('visitas: cifras del mes, lista por empresa con enlace y por día', async () => {
    await pantalla();
    const bloque = screen.getByRole('region', { name: 'Visitas' });
    expect(bloque.querySelector('.cifras-visitas')).toHaveTextContent('3visitas3distintas2días de ruta');
    const lista = within(bloque).getByRole('list', { name: 'Visitadas' });
    expect(within(lista).getByRole('link', { name: /PRUEBA Ranking Dos/ })).toHaveAttribute('href', '/instaladoras/r2');
    expect(lista).toHaveTextContent('PRUEBA Constructora Borrada (eliminada)');
    fireEvent.click(within(bloque).getByRole('button', { name: 'Todo' }));
    expect(lista.textContent).toMatch(/PRUEBA Ranking Dos.*VIP.*Albacete · 2 visitas/);
    fireEvent.click(within(bloque).getByRole('button', { name: 'Por día' }));
    expect(within(bloque).getByRole('region', { name: 'Visitas del 2026-12-08' })).toHaveTextContent('2 visitas');
    fireEvent.click(within(bloque).getByRole('button', { name: 'Constructoras' }));
    expect(within(bloque).queryByRole('region', { name: 'Visitas del 2026-12-08' })).not.toBeInTheDocument();
  });

  it('mejores clasificadas sin atender, cambiando el plazo', async () => {
    await pantalla();
    const bloque = screen.getByRole('region', { name: 'Mejores clasificadas sin atender' });
    const lista = () => within(bloque).getAllByRole('listitem').map((li) => li.textContent);
    expect(lista()).toHaveLength(2);
    expect(lista()[0]).toMatch(/^2º.*PRUEBA Ranking Dos.*VIP.*Sin notas/);
    expect(lista()[1]).toMatch(/^3º.*PRUEBA Ranking Tres.*Última nota hace \d+ meses/);
    fireEvent.click(within(bloque).getByRole('button', { name: 'Sin notas nunca' }));
    expect(lista()).toHaveLength(1);
    expect(bloque.querySelector(".resumen-atencion")).toHaveTextContent('1 sin atender · 2 atendidas de 3 en el ranking de Albacete');
  });
});
