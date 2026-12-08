import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cpCoherente, validarConstructora, validarObra, validarOportunidad, validarRelacion } from '../comercial/validacion';
import { analizarDireccion, verificarDireccion } from '../comercial/verificarDireccion';
import type { Constructora, Contacto, Obra, Recordatorio, Relacion } from '../comercial/tipos';
import { normalizarTelefono, parsearVCard } from '../comercial/contactosTelefono';
import { instaladorasDeConstructora } from '../comercial/resumenConstructora';
import { separarDireccion } from '../comercial/direccion';

// ---------- Datos ficticios solo para pruebas ----------
const estadoComercial = {
  constructoras: [] as Constructora[],
  relaciones: [] as Relacion[],
  obras: [] as Obra[],
  oportunidades: [],
  contactos: [] as Contacto[],
  recordatorios: [] as Recordatorio[],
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
  useEmpresas: () => ({ empresas: instaladoras, cargando: false, error: '', actualizadoEn: null, desdeCache: false, actualizar: vi.fn(), recargarLocal: async () => {} }),
}));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ usuario: { email: 'prueba@ejemplo.com' } }) }));

// Repositorio simulado: registra lo que se guardaría en Firestore (con funciones normales, no vi.fn).
const guardado = vi.hoisted(() => ({ llamadas: [] as Array<{ coleccion: string; id: string | null; datos: Record<string, unknown> }> }));
vi.mock('../comercial/repositorio', async (orig) => {
  const registrar = (coleccion: string) => async (id: string | null, datos: Record<string, unknown>) => {
    guardado.llamadas.push({ coleccion, id, datos });
    return id ?? `nuevo-${coleccion}`;
  };
  return {
    // Las funciones de cálculo (sin Firestore) son las reales.
    planEliminacion: (await orig<typeof import('../comercial/repositorio')>()).planEliminacion,
    guardarInstaladora: registrar('empresas'),
    eliminarEmpresa: async (tipo: string, id: string, plan: unknown, importada: boolean) => {
      guardado.llamadas.push({ coleccion: 'eliminar', id, datos: { tipo, plan, importada } });
    },
    eliminarContacto: async () => {},
    guardarConstructora: registrar('constructoras'),
    guardarRelacion: registrar('relaciones'),
    guardarObra: registrar('obras'),
    guardarOportunidad: registrar('oportunidades'),
    guardarContacto: registrar('contactos'),
    crearContactos: async (lista: unknown[]) => lista.map((_, i) => `importado-${i}`),
    asignarJefeObra: async () => {},
    anadirJefesObra: async (obraId: string, ids: string[]) => {
      guardado.llamadas.push({ coleccion: 'anadirJefes', id: obraId, datos: { ids } });
    },
    quitarJefesObra: async (obraId: string, ids: string[]) => {
      guardado.llamadas.push({ coleccion: 'quitarJefes', id: obraId, datos: { ids } });
    },
    eliminarObra: async (id: string) => {
      guardado.llamadas.push({ coleccion: 'eliminarObra', id, datos: {} });
    },
    guardarRecordatorio: registrar('recordatorios'),
    eliminarRecordatorio: async (id: string) => {
      guardado.llamadas.push({ coleccion: 'eliminarRecordatorio', id, datos: {} });
    },
    agregarNota: async () => {},
    escucharNotas: () => () => {},
  };
});

// Leaflet necesita un navegador real: se sustituye por un componente que muestra lo que recibe.
vi.mock('../mapa/MapaLeaflet', () => ({
  default: ({ empresas }: { empresas: Array<{ id: string; tipo?: string; vip?: boolean }> }) => (
    <ul aria-label="Marcadores">
      {empresas.map((e) => (
        <li key={e.id} data-tipo={e.tipo ?? 'instaladora'} data-vip={e.vip ? 'si' : undefined}>
          {e.id}
        </li>
      ))}
    </ul>
  ),
}));

// El selector de punto usa Leaflet: en las pruebas se sustituye por un botón que «toca» unas coordenadas.
vi.mock('../comercial/componentes/MapaSelector', () => ({
  default: ({ onElegir }: { onElegir: (u: { lat: number; lng: number; origen: string }) => void }) => (
    <button type="button" onClick={() => onElegir({ lat: 39.123456, lng: -0.654321, origen: 'Marcada en el mapa' })}>
      Tocar punto de prueba
    </button>
  ),
}));

import EmpresaFichaPage from '../pages/EmpresaFichaPage';
import ConstructorasPage from '../pages/ConstructorasPage';
import ObraPage from '../pages/ObraPage';
import SeguimientoPage from '../pages/SeguimientoPage';
import MapaPage from '../pages/MapaPage';
import RecordatoriosPage from '../pages/RecordatoriosPage';
import { enlaceCalendario } from '../comercial/recordatorios';
import { FormRelacion } from '../comercial/componentes/FormRelacion';

afterEach(cleanup);
beforeEach(() => {
  guardado.llamadas = [];
  estadoComercial.constructoras = [];
  estadoComercial.relaciones = [];
  estadoComercial.obras = [];
  estadoComercial.contactos = [];
  estadoComercial.recordatorios = [];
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
  it('constructora: solo el nombre es obligatorio; C.P. coherente con la provincia', () => {
    expect(validarConstructora({})).toEqual({ nombre: expect.any(String) });
    expect(validarConstructora({ nombre: 'X', cp: '12001', provincia: 'Valencia' }).cp).toBeDefined();
    expect(validarConstructora({ nombre: 'X', cp: '46001', provincia: 'Valencia' })).toEqual({});
    expect(cpCoherente('12100', 'Castellón')).toBe(true);
    expect(cpCoherente('02001', 'Albacete')).toBe(true);
    expect(cpCoherente('02001', 'Valencia')).toBe(false);
    expect(validarConstructora({ nombre: 'X', cp: '02640', provincia: 'Albacete' })).toEqual({});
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
  it('alta mínima: nombre y dirección en una línea', async () => {
    enRuta('/constructoras/nueva', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe el nombre');
    expect(guardado.llamadas).toHaveLength(0);
    // Solo hay dos campos de texto: nombre y dirección.
    expect(screen.getAllByRole('textbox')).toHaveLength(2);

    escribir(/Nombre de la constructora/, 'PRUEBA Nueva SL');
    escribir(/^Dirección/, 'C/ Mayor 5, 46700 Gandia');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Datos comprobados' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    const { coleccion, id, datos } = guardado.llamadas[0];
    expect(coleccion).toBe('constructoras');
    expect(id).toBeNull();
    expect(datos).toMatchObject({
      nombre: 'PRUEBA Nueva SL', direccion: 'C/ Mayor 5', cp: '46700', municipio: 'Gandia', provincia: 'Valencia',
      estadoVerificacion: 'VERIFICADA', fuente: 'Alta manual',
    });
    expect(datos.ubicacion).toBeUndefined();
  });

  it('al editar solo el nombre no se tocan dirección ni ubicación (se conservan)', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(screen.getByLabelText(/^Dirección/)).toHaveValue('C/ Prueba, 1, 46001 València');
    escribir(/Nombre de la constructora/, 'PRUEBA Alfa Renombrada');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].id).toBe('c1');
    expect(guardado.llamadas[0].datos).toEqual({ nombre: 'PRUEBA Alfa Renombrada', estadoVerificacion: 'PENDIENTE DE VERIFICAR' });
  });

  it('al cambiar la dirección, la ubicación verificada se anula', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    expect(screen.getByRole('link', { name: 'Ver en el mapa' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    escribir(/^Dirección/, 'C/ Otra 2, 46001 València');
    expect(screen.getByRole('status')).toHaveTextContent('vuelve a verificarla');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ direccion: 'C/ Otra 2', cp: '46001' });
    expect('ubicacion' in guardado.llamadas[0].datos).toBe(true);
    expect(guardado.llamadas[0].datos.ubicacion).toBeUndefined();
  });

  it('eliminar pide confirmación y conserva las obras compartidas', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.obras = [
      { id: 'o-propia', nombre: 'Solo suya', constructoraIds: ['c1'], instaladoraIds: [], jefeObraIds: [], estado: 'EN ESTUDIO', fuente: 'x' },
      { id: 'o-comp', nombre: 'Compartida', constructoraIds: ['c1'], instaladoraIds: ['aselec-1'], jefeObraIds: [], estado: 'EN ESTUDIO', fuente: 'x' },
    ];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar constructora' }));
    const dialogo = screen.getByRole('alertdialog');
    expect(dialogo).toHaveTextContent('1 obras que solo son suyas');
    expect(dialogo).toHaveTextContent('1 obras compartidas se conservan');
    expect(guardado.llamadas).toHaveLength(0);
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0]).toMatchObject({
      coleccion: 'eliminar',
      id: 'c1',
      datos: { tipo: 'constructora', importada: false, plan: { obrasEliminar: ['o-propia'], obrasDesvincular: ['o-comp'] } },
    });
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
describe('limpieza al guardar', () => {
  it('quita espacios sobrantes y campos vacíos', async () => {
    const { limpiar } = await import('../comercial/validacion');
    expect(limpiar({ nombre: 'PEPE  CONSTRUCTORA ', municipio: ' Aldaia ', web: '   ', importe: 5 })).toEqual({ nombre: 'PEPE CONSTRUCTORA', municipio: 'Aldaia', importe: 5 });
  });
});

// ---------- Jefes de obra y contactos ----------
const JEFE: Contacto = {
  id: 'k1', nombre: 'PRUEBA Juan Jefe', rol: 'JEFE DE OBRA', telefonos: ['600 000 001'], emails: [],
  empresaTipo: 'constructora', empresaId: 'c1', instaladoraIds: ['aiecs-2'], fuente: 'Prueba',
};
const OBRA: Obra = {
  id: 'o1', nombre: 'PRUEBA Hospital', constructoraIds: ['c1'], instaladoraIds: ['aselec-1'], jefeObraIds: ['k1'], estado: 'ADJUDICADA', fuente: 'Prueba',
};

describe('contactos del teléfono', () => {
  it('lee un .vcf de Android (varios teléfonos, email y nombre con tildes en quoted-printable)', () => {
    const vcf = [
      'BEGIN:VCARD', 'VERSION:2.1',
      'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Garc=C3=ADa;Jos=C3=A9;;;',
      'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 Garc=C3=ADa',
      'TEL;CELL:+34 600 11 22 33', 'TEL;WORK:961234567', 'EMAIL;HOME:Jose@Ejemplo.com', 'END:VCARD',
      'BEGIN:VCARD', 'VERSION:3.0', 'N:Pérez;Ana;;;', 'TEL;TYPE=CELL:611222333', 'END:VCARD',
    ].join('\r\n');
    expect(parsearVCard(vcf)).toEqual([
      { nombre: 'José García', telefonos: ['+34 600 11 22 33', '961234567'], emails: ['jose@ejemplo.com'] },
      { nombre: 'Ana Pérez', telefonos: ['611222333'], emails: [] },
    ]);
  });
  it('compara teléfonos sin prefijo ni espacios (para no duplicar)', () => {
    expect(normalizarTelefono('+34 600 11 22 33')).toBe('600112233');
    expect(normalizarTelefono('0034600112233')).toBe('600112233');
    expect(normalizarTelefono('600-112-233')).toBe('600112233');
  });
});

describe('constructora de un vistazo', () => {
  it('reúne instaladoras de relaciones, obras y jefes de obra (sin descartadas)', () => {
    const rel: Relacion[] = [
      { id: 'r1', constructoraId: 'c1', instaladoraId: 'aselec-1', tipo: 'Otra', fuente: 'Acta', estado: 'VERIFICADA', fechaComprobacion: '2026-11-28' },
      { id: 'r2', constructoraId: 'c1', instaladoraId: 'aselec-9', tipo: 'Otra', fuente: 'X', estado: 'DESCARTADA' },
    ];
    const r = instaladorasDeConstructora('c1', rel, [OBRA], [JEFE]);
    expect(r.map((x) => x.instaladoraId).sort()).toEqual(['aiecs-2', 'aselec-1']);
    expect(r.find((x) => x.instaladoraId === 'aselec-1')).toMatchObject({ verificada: true, vias: ['Relación verificada', 'Obra: PRUEBA Hospital'] });
    expect(r.find((x) => x.instaladoraId === 'aiecs-2')?.vias).toEqual(['Jefe de obra: PRUEBA Juan Jefe']);
  });

  it('al editar un jefe de obra se conservan sus otros teléfonos', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.contactos = [{ ...JEFE, telefonos: ['600 000 001', '961 000 000'], emails: ['a@b.es'] }];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    const jefes = screen.getByRole('region', { name: 'Jefes de obra' });
    fireEvent.click(within(jefes).getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Móvil'), { target: { value: '699 999 999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar jefe de obra' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0]).toMatchObject({ id: 'k1', datos: { telefonos: ['699 999 999', '961 000 000'], emails: ['a@b.es'] } });
    expect(guardado.llamadas[0].datos).not.toHaveProperty('rol');
  });
});

describe('dirección en una línea', () => {
  it('separa calle, C.P., municipio y provincia', () => {
    expect(separarDireccion('C/ Colón 12, 46004 València')).toEqual({ direccion: 'C/ Colón 12', cp: '46004', municipio: 'València', provincia: 'Valencia' });
    expect(separarDireccion('Av. Almazora, 58 bajo, 12005 Castelló de la Plana')).toMatchObject({ direccion: 'Av. Almazora, 58 bajo', cp: '12005', provincia: 'Castellón' });
    expect(separarDireccion('Polígono sin código')).toEqual({ direccion: 'Polígono sin código' });
  });
  it('dirección copiada de Google Maps: el municipio capital no se pierde y se quita «España»', () => {
    expect(separarDireccion('C. Teodoro Camino, 10, 02002 Albacete, España')).toEqual({ direccion: 'C. Teodoro Camino, 10', cp: '02002', municipio: 'Albacete', provincia: 'Albacete' });
    expect(separarDireccion('C. Mayor, 30, 02001 Albacete')).toMatchObject({ municipio: 'Albacete' });
    expect(separarDireccion('C. San Francisco, 5, 02640 Almansa, Albacete')).toMatchObject({ municipio: 'Almansa', provincia: 'Albacete' });
    expect(separarDireccion('Calle Colón, 12, 46004 Valencia, Valencia, España')).toMatchObject({ municipio: 'Valencia' });
    expect(separarDireccion('Av. del Mar, 3, 12001 Castellón de la Plana, Castellón')).toMatchObject({ municipio: 'Castellón de la Plana' });
  });
  it('polígono copiado de Google: manda la calle de dentro', () => {
    expect(analizarDireccion('Pol. Ind. Campollano, C. B, 12')).toEqual({ calle: 'Calle B', numero: 12 });
    expect(analizarDireccion('Pol. Ind. Campollano, Av. Cuarta, 7')).toEqual({ calle: 'Avenida Cuarta', numero: 7 });
  });
});

describe('seguimiento: obras de una empresa', () => {
  it('busca una constructora o instaladora y muestra solo sus obras', () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.obras = [
      OBRA,
      { ...OBRA, id: 'o2', nombre: 'PRUEBA Nave sin constructora', constructoraIds: [], instaladoraIds: ['aiecs-2'], jefeObraIds: [] },
    ];
    enRuta('/seguimiento?pestana=obras', '/seguimiento', <SeguimientoPage />);
    const lista = () => screen.getByRole('list', { name: 'Obras' });
    expect(within(lista()).getAllByRole('link')).toHaveLength(2);

    const buscador = screen.getByLabelText('Obras de una constructora o instaladora');
    fireEvent.change(buscador, { target: { value: 'instaladora dos' } });
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Dos/ }));
    expect(within(lista()).getAllByRole('link').map((a) => a.textContent)).toEqual([expect.stringContaining('PRUEBA Nave sin constructora')]);
    expect(screen.getByRole('link', { name: 'Abrir su ficha' })).toHaveAttribute('href', '/instaladoras/aiecs-2');

    fireEvent.click(screen.getByRole('button', { name: 'Quitar PRUEBA Instaladora Dos' }));
    fireEvent.change(screen.getByLabelText('Obras de una constructora o instaladora'), { target: { value: 'alfa' } });
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Construcciones Alfa/ }));
    expect(within(lista()).getAllByRole('link').map((a) => a.textContent)).toEqual([expect.stringContaining('PRUEBA Hospital')]);
  });
});

// ---------- Rediseño: obras con dirección, empresas y jefes separados ----------
describe('obra (rediseño)', () => {
  const PEDRO: Contacto = { ...JEFE, id: 'k2', nombre: 'PRUEBA Pedro', empresaTipo: 'instaladora', empresaId: 'aselec-1', instaladoraIds: [] };
  const LIBRE: Contacto = { ...JEFE, id: 'k3', nombre: 'PRUEBA Libre', empresaId: 'c1' };
  const preparar = () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.obras = [{ ...OBRA, jefeObraIds: ['k1', 'k2'], provincia: 'Valencia', direccion: 'C/ Hospital 1', cp: '46001', municipio: 'València' }];
    estadoComercial.contactos = [JEFE, PEDRO, LIBRE];
  };

  it('nueva obra: solo nombre, dirección y provincia; nace con la empresa desde la que se crea', async () => {
    enRuta('/obras/nueva?constructora=c1', '/obras/:id', <ObraPage />);
    escribir(/Nombre de la obra/, 'PRUEBA Colegio');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Elige la provincia');
    fireEvent.change(screen.getByLabelText(/Provincia/), { target: { value: 'Castellón' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ nombre: 'PRUEBA Colegio', provincia: 'Castellón', constructoraIds: ['c1'], instaladoraIds: [], jefeObraIds: [] });
  });

  it('la provincia sale del código postal y no puede contradecirlo', async () => {
    enRuta('/obras/nueva', '/obras/:id', <ObraPage />);
    escribir(/Nombre de la obra/, 'PRUEBA Nave');
    escribir('Dirección', 'C/ Mayor 1, 12001 Castelló de la Plana');
    fireEvent.change(screen.getByLabelText(/Provincia/), { target: { value: 'Valencia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('es de Castellón');
    fireEvent.change(screen.getByLabelText(/Provincia/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ cp: '12001', provincia: 'Castellón' });
  });

  it('separa los jefes de obra según sean de la constructora o de la instaladora', () => {
    preparar();
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    const constructora = screen.getByRole('group', { name: 'Constructora PRUEBA Construcciones Alfa' });
    const instaladora = screen.getByRole('group', { name: 'Instaladora PRUEBA Instaladora Uno' });
    expect(within(constructora).getByRole('list', { name: /en esta obra/ })).toHaveTextContent('PRUEBA Juan Jefe');
    expect(within(constructora).queryByText('PRUEBA Pedro')).not.toBeInTheDocument();
    expect(within(instaladora).getByRole('list', { name: /en esta obra/ })).toHaveTextContent('PRUEBA Pedro');
    // El jefe de la constructora que aún no está en la obra se ofrece para asignarlo.
    fireEvent.click(within(constructora).getByRole('button', { name: '+ PRUEBA Libre' }));
    expect(guardado.llamadas.at(-1)).toMatchObject({ coleccion: 'anadirJefes', id: 'o1', datos: { ids: ['k3'] } });
    fireEvent.click(within(instaladora).getByRole('button', { name: 'Quitar a PRUEBA Pedro de esta obra' }));
    expect(guardado.llamadas.at(-1)).toMatchObject({ coleccion: 'quitarJefes', id: 'o1', datos: { ids: ['k2'] } });
  });

  it('alta de un jefe a mano dentro de la instaladora: queda en esa empresa y asignado a la obra', async () => {
    preparar();
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    const instaladora = screen.getByRole('group', { name: 'Instaladora PRUEBA Instaladora Uno' });
    fireEvent.click(within(instaladora).getByRole('button', { name: '+ Jefe a mano' }));
    const form = screen.getByRole('form', { name: 'Nuevo jefe de obra' });
    fireEvent.change(within(form).getByLabelText(/Nombre/), { target: { value: 'PRUEBA Luis' } });
    fireEvent.change(within(form).getByLabelText('Móvil'), { target: { value: '600 111 222' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar jefe de obra' }));
    await waitFor(() => expect(guardado.llamadas.find((l) => l.coleccion === 'anadirJefes')).toBeTruthy());
    expect(guardado.llamadas[0].datos).toMatchObject({ nombre: 'PRUEBA Luis', telefonos: ['600 111 222'], empresaTipo: 'instaladora', empresaId: 'aselec-1' });
    expect(guardado.llamadas.find((l) => l.coleccion === 'anadirJefes')).toMatchObject({ id: 'o1', datos: { ids: ['nuevo-contactos'] } });
  });

  it('importa varios jefes de la agenda a la constructora y los asigna a la obra', async () => {
    preparar();
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    const constructora = screen.getByRole('group', { name: 'Constructora PRUEBA Construcciones Alfa' });
    fireEvent.click(within(constructora).getByRole('button', { name: 'De mis contactos' }));
    const vcf = ['BEGIN:VCARD', 'FN:PRUEBA Ana', 'TEL:611222333', 'END:VCARD', 'BEGIN:VCARD', 'FN:PRUEBA Eva', 'TEL:622333444', 'END:VCARD'].join(String.fromCharCode(13, 10));
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([vcf], 'c.vcf', { type: 'text/vcard' })] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 jefes de obra' }));
    await waitFor(() => expect(guardado.llamadas.find((l) => l.coleccion === 'anadirJefes')).toMatchObject({ id: 'o1', datos: { ids: ['importado-0', 'importado-1'] } }));
  });

  it('añade una constructora con «Ver todas» y quita una empresa junto con sus jefes en la obra', async () => {
    preparar();
    estadoComercial.constructoras = [CONSTRUCTORA, { ...CONSTRUCTORA, id: 'c2', nombre: 'PRUEBA MONGAR', ubicacion: undefined }];
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    fireEvent.click(screen.getByRole('button', { name: '+ Añadir constructora' }));
    fireEvent.click(screen.getByRole('button', { name: '▾ Ver todas (1)' }));
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA MONGAR/ }));
    // Elegirla no guarda: hay que pulsar «+ Añadir constructora».
    expect(guardado.llamadas).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: '+ Añadir constructora' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toEqual({ constructoraIds: ['c1', 'c2'] });

    const instaladora = screen.getByRole('group', { name: 'Instaladora PRUEBA Instaladora Uno' });
    fireEvent.click(within(instaladora).getByRole('button', { name: 'Quitar' }));
    fireEvent.click(within(instaladora).getByRole('button', { name: 'Sí, quitar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(2));
    expect(guardado.llamadas[1].datos).toEqual({ instaladoraIds: [], jefeObraIds: ['k1'] });
  });

  it('añade una instaladora buscándola y pulsando «+ Añadir instaladora»', async () => {
    preparar();
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    fireEvent.click(screen.getByRole('button', { name: '+ Añadir instaladora' }));
    const boton = screen.getByRole('button', { name: '+ Añadir instaladora' });
    expect(boton).toBeDisabled();
    escribir('Busca la instaladora', 'dos');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Dos/ }));
    expect(boton).toBeEnabled();
    fireEvent.click(boton);
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toEqual({ instaladoraIds: ['aselec-1', 'aiecs-2'] });
  });

  it('desde la obra se puede crear una instaladora nueva y queda añadida a la obra', async () => {
    preparar();
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    fireEvent.click(screen.getByRole('button', { name: '+ Añadir instaladora' }));
    expect(screen.getByRole('link', { name: '¿No está? Crear nueva instaladora' })).toHaveAttribute('href', '/instaladoras/nueva?obra=o1');
  });

  it('una instaladora elegida del listado desde una obra se añade a esa obra', async () => {
    preparar();
    enRuta('/instaladoras/nueva?obra=o1', '/instaladoras/:id', <EmpresaFichaPage tipo="instaladora" />);
    expect(screen.getByText(/Se añadirá a la obra/)).toBeInTheDocument();
    escribir('¿Ya está en el listado? Búscala', 'dos');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Dos/ }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0]).toMatchObject({ coleccion: 'obras', id: 'o1', datos: { instaladoraIds: ['aselec-1', 'aiecs-2'] } });
  });

  it('una obra puede quedarse sin constructora o sin instaladora', () => {
    estadoComercial.obras = [{ ...OBRA, constructoraIds: [], jefeObraIds: [] }];
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    expect(screen.getByRole('region', { name: 'Constructoras de la obra' })).toHaveTextContent('Sin constructora asignada');
    expect(screen.getByRole('region', { name: 'Instaladoras de la obra' })).toHaveTextContent('PRUEBA Instaladora Uno');
  });

  it('se puede eliminar la obra, con confirmación', async () => {
    preparar();
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar obra' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('las empresas y los jefes de obra no se borran');
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(guardado.llamadas).toEqual([{ coleccion: 'eliminarObra', id: 'o1', datos: {} }]));
  });
});

describe('fichas de empresa (rediseño)', () => {
  it('constructora: jefes agrupados por la obra que llevan, y los que no tienen obra aparte', () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.obras = [
      { ...OBRA, jefeObraIds: ['k1', 'k2'] },
      { ...OBRA, id: 'o2', nombre: 'PRUEBA Biblioteca', jefeObraIds: ['k1'] },
    ];
    estadoComercial.contactos = [JEFE, { ...JEFE, id: 'k2', nombre: 'PRUEBA Pedro', empresaTipo: 'instaladora', empresaId: 'aselec-1' }, { ...JEFE, id: 'k3', nombre: 'PRUEBA Libre' }];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    const jefes = screen.getByRole('region', { name: 'Jefes de obra' });
    const hospital = within(jefes).getByRole('group', { name: 'Jefes de la obra PRUEBA Hospital' });
    expect(hospital).toHaveTextContent('PRUEBA Juan Jefe');
    // Pedro es de la instaladora: no sale entre los jefes de la constructora.
    expect(hospital).not.toHaveTextContent('PRUEBA Pedro');
    expect(within(jefes).getByRole('group', { name: 'Jefes de la obra PRUEBA Biblioteca' })).toHaveTextContent('PRUEBA Juan Jefe');
    expect(within(jefes).getByRole('group', { name: 'Sin obra asignada' })).toHaveTextContent('PRUEBA Libre');
    // Las obras son tarjetas que enlazan a su ficha.
    expect(within(screen.getByRole('region', { name: 'Obras' })).getByRole('link', { name: 'Obra PRUEBA Hospital' })).toHaveAttribute('href', '/obras/o1');
    expect(screen.queryByRole('navigation', { name: 'De un vistazo' })).not.toBeInTheDocument();
  });

  it('VIP: se marca y se quita desde la ficha, tocando solo ese campo', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Marcar como VIP' })));
    expect(guardado.llamadas).toEqual([{ coleccion: 'constructoras', id: 'c1', datos: { vip: true } }]);
    cleanup();
    guardado.llamadas = [];
    estadoComercial.constructoras = [{ ...CONSTRUCTORA, vip: true }];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    expect(screen.getByText('VIP', { selector: '.estado-vip' })).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'VIP · quitar' })));
    expect(guardado.llamadas).toEqual([{ coleccion: 'constructoras', id: 'c1', datos: { vip: undefined } }]);
  });

  it('VIP en instaladoras: se guarda en su colección', async () => {
    enRuta('/instaladoras/aselec-1', '/instaladoras/:id', <EmpresaFichaPage tipo="instaladora" />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Marcar como VIP' })));
    expect(guardado.llamadas).toEqual([{ coleccion: 'empresas', id: 'aselec-1', datos: { vip: true } }]);
  });

  it('sin ubicación: botón para buscarla en Google Maps; con ubicación, «Cómo llegar»', () => {
    enRuta('/instaladoras/aiecs-2', '/instaladoras/:id', <EmpresaFichaPage tipo="instaladora" />);
    expect(screen.getByRole('link', { name: /Buscar en Google Maps/ })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=PRUEBA%20Instaladora%20Dos%2C%20Onda',
    );
    cleanup();
    enRuta('/instaladoras/aselec-1', '/instaladoras/:id', <EmpresaFichaPage tipo="instaladora" />);
    expect(screen.queryByRole('link', { name: /Buscar en Google Maps/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cómo llegar (Google Maps)' })).toBeInTheDocument();
  });

  it('instaladora nueva: primero se puede buscar en el listado', () => {
    enRuta('/instaladoras/nueva', '/instaladoras/:id', <EmpresaFichaPage tipo="instaladora" />);
    escribir('¿Ya está en el listado? Búscala', 'uno');
    expect(screen.getByRole('button', { name: /PRUEBA Instaladora Uno/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de la instaladora/)).toBeInTheDocument();
  });
});

describe('mapa (rediseño)', () => {
  it('muestra instaladoras, constructoras y obras verificadas, combinables', () => {
    estadoComercial.constructoras = [CONSTRUCTORA, { ...CONSTRUCTORA, id: 'c-sin', ubicacion: undefined }];
    estadoComercial.obras = [
      { ...OBRA, cp: '46001', ubicacion: { lat: 39.47, lng: -0.37, origen: 'prueba' } },
      { ...OBRA, id: 'o-sin' },
    ];
    enRuta('/mapa', '/mapa', <MapaPage />);
    const marcadores = () => within(screen.getByRole('list', { name: 'Marcadores' })).queryAllByRole('listitem').map((m) => `${m.dataset.tipo}:${m.textContent}`);
    expect(marcadores()).toEqual(['instaladora:aselec-1', 'constructora:c1', 'obra:o1']);
    expect(screen.getByText('3 en el mapa')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    const hoja = screen.getByRole('dialog', { name: 'Filtros del mapa' });
    expect(within(hoja).getByText(/1 instaladoras · 1 constructoras · 1 obras en el mapa/)).toBeInTheDocument();
    // Con el panel abierto no se ven los botones redondos.
    expect(screen.queryByRole('button', { name: 'Mi ubicación' })).not.toBeInTheDocument();
    fireEvent.click(within(hoja).getByRole('button', { name: /^Instaladoras$/ }));
    expect(marcadores()).toEqual(['constructora:c1', 'obra:o1']);
    fireEvent.click(within(hoja).getByRole('button', { name: /^Constructoras$/ }));
    expect(marcadores()).toEqual(['obra:o1']);
    fireEvent.click(within(hoja).getByRole('button', { name: 'Castellón' }));
    expect(marcadores()).toEqual([]);
    fireEvent.click(within(hoja).getByRole('button', { name: 'Ver mapa' }));
    // El botón avisa de que hay filtros puestos y el resumen dice la provincia.
    expect(screen.getByRole('button', { name: 'Filtros (2 activos)' })).toBeInTheDocument();
    expect(screen.getByText('0 en el mapa · Castellón')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mi ubicación' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ruta del día/ })).toHaveAttribute('href', '/ruta');
    expect(screen.getByRole('link', { name: 'Empresas cercanas' })).toHaveAttribute('href', '/empresas?cercanas=1');
  });

  it('las constructoras VIP llegan al mapa con su marca', () => {
    estadoComercial.constructoras = [{ ...CONSTRUCTORA, vip: true }];
    enRuta('/mapa', '/mapa', <MapaPage />);
    const vip = within(screen.getByRole('list', { name: 'Marcadores' })).queryAllByRole('listitem').filter((m) => m.dataset.vip === 'si');
    expect(vip.map((m) => m.textContent)).toEqual(['c1']);
  });

  it('el botón + ofrece dar de alta instaladora, constructora u obra', () => {
    enRuta('/mapa', '/mapa', <MapaPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Dar de alta' }));
    const menu = screen.getByRole('menu', { name: 'Dar de alta' });
    expect(within(menu).getAllByRole('menuitem').map((a) => a.getAttribute('href'))).toEqual(['/instaladoras/nueva', '/constructoras/nueva', '/obras/nueva']);
  });
});

describe('ubicación marcada en el mapa', () => {
  it('una obra sin calle se guarda con el punto marcado en el mapa', async () => {
    enRuta('/obras/nueva', '/obras/:id', <ObraPage />);
    escribir(/Nombre de la obra/, 'PRUEBA Planta solar');
    fireEvent.change(screen.getByLabelText(/Provincia/), { target: { value: 'Valencia' } });
    fireEvent.click(screen.getByRole('button', { name: /Marcar en el mapa/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tocar punto de prueba' }));
    expect(screen.getByText('sí (punto marcado: 39.123456, -0.654321)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({
      nombre: 'PRUEBA Planta solar',
      provincia: 'Valencia',
      ubicacion: { lat: 39.123456, lng: -0.654321, origen: 'Marcada en el mapa' },
    });
  });

  it('mover el punto de una obra se guarda aunque la dirección no cambie', async () => {
    estadoComercial.obras = [{ ...OBRA, provincia: 'Valencia', ubicacion: { lat: 39.5, lng: -0.5, origen: 'Marcada en el mapa' } }];
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    expect(screen.getByText('Punto marcado en el mapa: 39.500000, -0.500000')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.click(screen.getByRole('button', { name: /Cambiar punto en el mapa/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tocar punto de prueba' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ ubicacion: { lat: 39.123456, lng: -0.654321 } });
  });
});

describe('recordatorios', () => {
  const OBRA_R: Obra = { ...OBRA, constructoraIds: [], instaladoraIds: [], jefeObraIds: [] };
  const VENCIDO: Recordatorio = { id: 'r1', entidadTipo: 'obra', entidadId: 'o1', mensaje: 'PRUEBA llamar al jefe de obra', fecha: '2020-01-01T09:00' };
  const FUTURO: Recordatorio = { id: 'r2', entidadTipo: 'constructora', entidadId: 'c1', mensaje: 'PRUEBA enviar oferta', fecha: '2099-05-01T10:30' };

  it('se crea desde la ficha de la obra con mensaje, día y hora (aparte de las notas)', async () => {
    estadoComercial.obras = [OBRA_R];
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    const bloque = screen.getByRole('region', { name: 'Recordatorios' });
    fireEvent.click(within(bloque).getByRole('button', { name: '+ Nuevo recordatorio' }));
    escribir('Mensaje', 'PRUEBA hablar con el jefe de obra del alumbrado');
    escribir('Día', '2099-03-04');
    escribir('Hora', '08:15');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar recordatorio' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0]).toMatchObject({
      coleccion: 'recordatorios',
      id: null,
      datos: { entidadTipo: 'obra', entidadId: 'o1', mensaje: 'PRUEBA hablar con el jefe de obra del alumbrado', fecha: '2099-03-04T08:15', hecho: false },
    });
  });

  it('no se guarda sin mensaje', () => {
    estadoComercial.obras = [OBRA_R];
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    fireEvent.click(screen.getByRole('button', { name: '+ Nuevo recordatorio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar recordatorio' }));
    expect(screen.getByText('Escribe el mensaje del recordatorio.')).toBeInTheDocument();
    expect(guardado.llamadas).toHaveLength(0);
  });

  it('en la ficha: el vencido se marca «Toca ya», se puede dar por hecho y llevar al calendario', async () => {
    estadoComercial.obras = [OBRA_R];
    estadoComercial.recordatorios = [VENCIDO];
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    const item = screen.getByRole('listitem', { name: 'Recordatorio: PRUEBA llamar al jefe de obra' });
    expect(item).toHaveTextContent('Toca ya');
    expect(within(item).getByRole('link', { name: 'Al calendario' }).getAttribute('href')).toContain('calendar.google.com');
    fireEvent.click(within(item).getByRole('button', { name: 'Hecho' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0]).toMatchObject({ coleccion: 'recordatorios', id: 'r1', datos: { hecho: true } });
  });

  it('en la ficha de constructora; eliminar pide confirmación', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.recordatorios = [FUTURO, VENCIDO];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    const bloque = screen.getByRole('region', { name: 'Recordatorios' });
    // Solo los suyos.
    expect(within(bloque).queryByText('PRUEBA llamar al jefe de obra')).not.toBeInTheDocument();
    const item = within(bloque).getByRole('listitem', { name: 'Recordatorio: PRUEBA enviar oferta' });
    expect(item).not.toHaveTextContent('Toca ya');
    fireEvent.click(within(item).getByRole('button', { name: 'Eliminar' }));
    expect(guardado.llamadas).toHaveLength(0);
    fireEvent.click(within(item).getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(guardado.llamadas[0]).toMatchObject({ coleccion: 'eliminarRecordatorio', id: 'r2' }));
  });

  it('la pantalla general separa los que ya tocan de los próximos y enlaza a su ficha', () => {
    estadoComercial.obras = [OBRA_R];
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.recordatorios = [VENCIDO, FUTURO, { ...FUTURO, id: 'r3', mensaje: 'PRUEBA hecho', hecho: true }];
    enRuta('/recordatorios', '/recordatorios', <RecordatoriosPage />);
    const tocan = screen.getByRole('region', { name: 'Ya tocan' });
    expect(within(tocan).getByRole('link', { name: /PRUEBA Hospital/ })).toHaveAttribute('href', '/obras/o1');
    expect(tocan).toHaveTextContent('PRUEBA llamar al jefe de obra');
    const proximos = screen.getByRole('region', { name: 'Próximos' });
    expect(within(proximos).getByRole('link', { name: /PRUEBA Construcciones Alfa/ })).toHaveAttribute('href', '/constructoras/c1');
    expect(screen.queryByText('PRUEBA hecho')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver hechos (1)' }));
    expect(screen.getByText('PRUEBA hecho')).toBeInTheDocument();
  });

  it('la pantalla general permite editar un recordatorio ahí mismo', async () => {
    estadoComercial.obras = [OBRA_R];
    estadoComercial.recordatorios = [VENCIDO];
    enRuta('/recordatorios', '/recordatorios', <RecordatoriosPage />);
    const item = screen.getByRole('listitem', { name: 'Recordatorio: PRUEBA llamar al jefe de obra' });
    fireEvent.click(within(item).getByRole('button', { name: 'Editar' }));
    const form = screen.getByRole('form', { name: 'Editar recordatorio' });
    expect(within(form).getByLabelText('Mensaje')).toHaveValue('PRUEBA llamar al jefe de obra');
    fireEvent.change(within(form).getByLabelText('Mensaje'), { target: { value: 'PRUEBA llamar mañana' } });
    fireEvent.change(within(form).getByLabelText('Día'), { target: { value: '2099-06-01' } });
    fireEvent.change(within(form).getByLabelText('Hora'), { target: { value: '09:15' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar recordatorio' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0]).toMatchObject({ coleccion: 'recordatorios', id: 'r1', datos: { mensaje: 'PRUEBA llamar mañana', fecha: '2099-06-01T09:15' } });
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Editar recordatorio' })).not.toBeInTheDocument());
  });

  it('enlace al calendario con la hora local de Madrid', () => {
    const url = new URL(enlaceCalendario(FUTURO, 'PRUEBA Alfa'));
    expect(url.searchParams.get('dates')).toBe('20990501T103000/20990501T110000');
    expect(url.searchParams.get('ctz')).toBe('Europe/Madrid');
    expect(url.searchParams.get('text')).toBe('PRUEBA Alfa: PRUEBA enviar oferta');
  });
});
