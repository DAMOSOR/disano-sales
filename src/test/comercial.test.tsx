import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cpCoherente, validarConstructora, validarObra, validarOportunidad, validarRelacion } from '../comercial/validacion';
import { analizarDireccion, verificarDireccion } from '../comercial/verificarDireccion';
import type { Constructora, Obra, Relacion } from '../comercial/tipos';

// ---------- Datos ficticios solo para pruebas ----------
const estadoComercial = {
  constructoras: [] as Constructora[],
  relaciones: [] as Relacion[],
  obras: [] as Obra[],
  oportunidades: [],
  cargando: false,
  error: '',
};
const instaladoras = [
  { id: 'aselec-1', nombre: 'PRUEBA Instaladora Uno', municipio: 'València', lat: 39.47, lng: -0.37 },
  { id: 'aiecs-2', nombre: 'PRUEBA Instaladora Dos', municipio: 'Onda' },
];

vi.mock('../comercial/ComercialContext', () => ({
  useComercial: () => estadoComercial,
  useComercialOpcional: () => estadoComercial,
}));
vi.mock('../empresas/EmpresasContext', () => ({
  useEmpresas: () => ({ empresas: instaladoras, cargando: false, error: '', actualizadoEn: null, desdeCache: false, actualizar: vi.fn() }),
}));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ usuario: { email: 'prueba@ejemplo.com' } }) }));

// Repositorio simulado: registra lo que se guardaría en Firestore (con funciones normales, no vi.fn).
const guardado = vi.hoisted(() => ({ llamadas: [] as Array<{ coleccion: string; id: string | null; datos: Record<string, unknown> }> }));
vi.mock('../comercial/repositorio', () => {
  const registrar = (coleccion: string) => async (id: string | null, datos: Record<string, unknown>) => {
    guardado.llamadas.push({ coleccion, id, datos });
    return id ?? `nuevo-${coleccion}`;
  };
  return {
    guardarConstructora: registrar('constructoras'),
    guardarRelacion: registrar('relaciones'),
    guardarObra: registrar('obras'),
    guardarOportunidad: registrar('oportunidades'),
    agregarNota: async () => {},
    escucharNotas: () => () => {},
  };
});

// Leaflet necesita un navegador real: se sustituye por un componente que muestra lo que recibe.
vi.mock('../mapa/MapaLeaflet', () => ({
  default: ({ empresas }: { empresas: Array<{ id: string; tipo?: string }> }) => (
    <ul aria-label="Marcadores">
      {empresas.map((e) => (
        <li key={e.id} data-tipo={e.tipo ?? 'instaladora'}>
          {e.id}
        </li>
      ))}
    </ul>
  ),
}));

import ConstructoraPage from '../pages/ConstructoraPage';
import ConstructorasPage from '../pages/ConstructorasPage';
import ObraPage from '../pages/ObraPage';
import MapaPage from '../pages/MapaPage';
import { FormRelacion } from '../comercial/componentes/FormRelacion';

afterEach(cleanup);
beforeEach(() => {
  guardado.llamadas = [];
  estadoComercial.constructoras = [];
  estadoComercial.relaciones = [];
  estadoComercial.obras = [];
});

const CONSTRUCTORA: Constructora = {
  id: 'c1',
  nombre: 'PRUEBA Construcciones Alfa',
  direccion: 'C/ Prueba, 1',
  cp: '46001',
  municipio: 'València',
  provincia: 'Valencia',
  fuente: 'Datos de prueba',
  estadoVerificacion: 'PENDIENTE DE VERIFICAR',
  ubicacion: { lat: 39.47, lng: -0.376, origen: 'prueba' },
};

const escribir = (etiqueta: RegExp | string, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

// ---------- Validaciones ----------
describe('validaciones', () => {
  it('constructora: nombre y fuente obligatorios; C.P. coherente con la provincia', () => {
    expect(validarConstructora({})).toMatchObject({ nombre: expect.any(String), fuente: expect.any(String) });
    expect(validarConstructora({ nombre: 'X', fuente: 'Y', cp: '12001', provincia: 'Valencia' }).cp).toBeDefined();
    expect(validarConstructora({ nombre: 'X', fuente: 'Y', cp: '46001', provincia: 'Valencia' })).toEqual({});
    expect(cpCoherente('12100', 'Castellón')).toBe(true);
  });
  it('constructora: solo Valencia o Castellón', () => {
    expect(validarConstructora({ nombre: 'X', fuente: 'Y', provincia: 'Madrid' as never }).provincia).toBeDefined();
  });
  it('relación: nunca sin fuente; VERIFICADA exige fecha de comprobación', () => {
    const base = { constructoraId: 'c', instaladoraId: 'i', tipo: 'Otra', estado: 'PENDIENTE DE CONFIRMACIÓN' as const };
    expect(validarRelacion(base).fuente).toBeDefined();
    expect(validarRelacion({ ...base, fuente: 'Acta' })).toEqual({});
    expect(validarRelacion({ ...base, fuente: 'Acta', estado: 'VERIFICADA' }).fechaComprobacion).toBeDefined();
    expect(validarRelacion({ ...base, fuente: 'Acta', estado: 'VERIFICADA', fechaComprobacion: '2026-11-28' })).toEqual({});
  });
  it('obra y oportunidad', () => {
    expect(validarObra({ nombre: 'O', fuente: 'F', importe: -5 }).importe).toBeDefined();
    expect(validarObra({ nombre: 'O', fuente: 'F', enlaceExpediente: 'ftp://x' }).enlaceExpediente).toBeDefined();
    expect(validarOportunidad({}).obraId).toBeDefined();
    expect(validarOportunidad({ constructoraId: 'c1' })).toEqual({});
  });
});

// ---------- Verificación de direcciones ----------
describe('verificación de dirección (IGN)', () => {
  it('separa calle y número', () => {
    expect(analizarDireccion('Av. Blasco Ibáñez, 127')).toEqual({ calle: 'Avenida Blasco Ibáñez', numero: 127 });
    expect(analizarDireccion('Apartado de correos 12').motivo).toBeDefined();
  });
  it('acepta solo portal exacto con el mismo C.P.', async () => {
    const buscar = async () => [
      { type: 'portal', portalNumber: 18, postalCode: '46022', lat: 1, lng: 1 },
      { type: 'portal', portalNumber: 127, postalCode: '46022', lat: 39.4761234567, lng: -0.3571234567, address: 'AVENIDA BLASCO IBAÑEZ 127' },
    ];
    const ok = await verificarDireccion('Av. Blasco Ibáñez, 127', '46022', 'València', buscar);
    expect(ok).toEqual({ ok: true, ubicacion: { lat: 39.476123, lng: -0.357123, origen: 'CartoCiudad (IGN) – portal exacto' }, detalle: 'AVENIDA BLASCO IBAÑEZ 127' });
    const otroCp = await verificarDireccion('Av. Blasco Ibáñez, 127', '46010', 'València', buscar);
    expect(otroCp.ok).toBe(false);
  });
  it('sin C.P. no verifica', async () => {
    expect((await verificarDireccion('C/ Mayor, 1', '', 'Onda', async () => [])).ok).toBe(false);
  });
});

// ---------- Constructoras: alta, edición, listado ----------
const enRuta = (ruta: string, patron: string, elemento: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path={patron} element={elemento} />
      </Routes>
    </MemoryRouter>,
  );

describe('constructoras', () => {
  it('no deja crear sin fuente y crea con los datos introducidos (sin campos vacíos)', async () => {
    enRuta('/constructoras/nueva', '/constructoras/:id', <ConstructoraPage />);
    escribir(/Nombre o razón social/, 'PRUEBA Nueva SL');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Indica de dónde procede la información.')).toBeInTheDocument();
    expect(guardado.llamadas).toHaveLength(0);

    escribir(/Fuente de procedencia/, 'Tarjeta de visita');
    escribir(/Municipio/, 'Gandia');
    escribir(/Provincia/, 'Valencia');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    const { coleccion, id, datos } = guardado.llamadas[0];
    expect(coleccion).toBe('constructoras');
    expect(id).toBeNull();
    expect(datos).toMatchObject({ nombre: 'PRUEBA Nueva SL', fuente: 'Tarjeta de visita', municipio: 'Gandia', provincia: 'Valencia', estadoVerificacion: 'PENDIENTE DE VERIFICAR' });
    expect(datos.ubicacion).toBeUndefined();
  });

  it('al editar y cambiar la dirección, la ubicación verificada se anula', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    enRuta('/constructoras/c1', '/constructoras/:id', <ConstructoraPage />);
    expect(screen.getByRole('link', { name: 'Ver en el mapa' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos' }));
    escribir(/^Dirección/, 'C/ Otra, 2');
    expect(screen.getByRole('status')).toHaveTextContent('vuelve a verificarla');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].id).toBe('c1');
    expect(guardado.llamadas[0].datos).toMatchObject({ direccion: 'C/ Otra, 2' });
    expect(guardado.llamadas[0].datos.ubicacion).toBeUndefined();
  });

  it('listado: busca por nombre/municipio y filtra por provincia', () => {
    estadoComercial.constructoras = [
      CONSTRUCTORA,
      { ...CONSTRUCTORA, id: 'c2', nombre: 'PRUEBA Obras Beta', municipio: 'Vila-real', provincia: 'Castellón', cp: '12540', ubicacion: undefined },
    ];
    enRuta('/constructoras', '/constructoras', <ConstructorasPage />);
    const lista = () => screen.getByRole('list', { name: 'Listado de constructoras' });
    expect(within(lista()).getAllByRole('link')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Castellón' }));
    expect(within(lista()).getAllByRole('link').map((l) => l.textContent)).toEqual([expect.stringContaining('PRUEBA Obras Beta')]);
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    escribir('Buscar constructora o municipio', 'valencia');
    expect(within(lista()).getAllByRole('link').map((l) => l.textContent)).toEqual([expect.stringContaining('PRUEBA Construcciones Alfa')]);
  });
});

// ---------- Relaciones ----------
describe('relaciones constructora ↔ instaladora', () => {
  it('exige fuente, empieza como PENDIENTE DE CONFIRMACIÓN y guarda la instaladora elegida', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    const onCerrar = vi.fn();
    render(
      <MemoryRouter>
        <FormRelacion inicial={{ constructoraId: 'c1' }} onCerrar={onCerrar} />
      </MemoryRouter>,
    );
    escribir(/^Instaladora eléctrica/, 'uno');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Uno/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar relación' }));
    expect(await screen.findByText('Indica la fuente o evidencia de la relación.')).toBeInTheDocument();
    expect(guardado.llamadas).toHaveLength(0);

    escribir(/Fuente \/ evidencia/, 'Acta de adjudicación');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar relación' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0]).toMatchObject({
      coleccion: 'relaciones',
      id: null,
      datos: { constructoraId: 'c1', instaladoraId: 'aselec-1', fuente: 'Acta de adjudicación', estado: 'PENDIENTE DE CONFIRMACIÓN' },
    });
    expect(onCerrar).toHaveBeenCalled();
  });
});

// ---------- Obras ----------
describe('obras', () => {
  it('una obra guarda varias empresas relacionadas', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    enRuta('/obras/nueva?constructora=c1', '/obras/:id', <ObraPage />);
    expect(screen.getByRole('list', { name: 'Constructoras: seleccionadas' })).toHaveTextContent('PRUEBA Construcciones Alfa');
    escribir(/Nombre de la obra/, 'PRUEBA Colegio');
    escribir(/Fuente de información/, 'Perfil del contratante');
    escribir('Instaladoras eléctricas', 'instaladora');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Uno/ }));
    escribir('Instaladoras eléctricas', 'instaladora');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Dos/ }));
    escribir(/Importe/, '125000');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({
      nombre: 'PRUEBA Colegio',
      constructoraIds: ['c1'],
      instaladoraIds: ['aselec-1', 'aiecs-2'],
      importe: 125000,
      estado: 'EN ESTUDIO',
    });
  });
});

// ---------- Mapa ----------
describe('mapa con instaladoras y constructoras', () => {
  it('filtra por tipo y solo muestra ubicaciones verificadas', () => {
    estadoComercial.constructoras = [CONSTRUCTORA, { ...CONSTRUCTORA, id: 'c-sin', ubicacion: undefined }];
    enRuta('/mapa', '/mapa', <MapaPage />);
    const marcadores = () => within(screen.getByRole('list', { name: 'Marcadores' })).queryAllByRole('listitem');
    // Ambas: 1 instaladora con ubicación + 1 constructora con ubicación (la que no tiene, no aparece).
    expect(marcadores().map((m) => `${m.dataset.tipo}:${m.textContent}`)).toEqual(['instaladora:aselec-1', 'constructora:c1']);
    fireEvent.click(screen.getByRole('button', { name: /^Constructoras$/ }));
    expect(marcadores().map((m) => m.textContent)).toEqual(['c1']);
    fireEvent.click(screen.getByRole('button', { name: /^Instaladoras$/ }));
    expect(marcadores().map((m) => m.textContent)).toEqual(['aselec-1']);
    expect(screen.getByText(/1 instaladoras · 1 constructoras en el mapa/)).toBeInTheDocument();
  });
});

describe('limpieza al guardar', () => {
  it('quita espacios sobrantes y campos vacíos', async () => {
    const { limpiar } = await import('../comercial/validacion');
    expect(limpiar({ nombre: 'PEPE  CONSTRUCTORA ', municipio: ' Aldaia ', web: '   ', importe: 5 })).toEqual({ nombre: 'PEPE CONSTRUCTORA', municipio: 'Aldaia', importe: 5 });
  });
});
