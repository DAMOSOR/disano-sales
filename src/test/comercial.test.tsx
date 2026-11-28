import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cpCoherente, validarConstructora, validarObra, validarOportunidad, validarRelacion } from '../comercial/validacion';
import { analizarDireccion, verificarDireccion } from '../comercial/verificarDireccion';
import type { Constructora, Contacto, Obra, Relacion } from '../comercial/tipos';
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

import EmpresaFichaPage from '../pages/EmpresaFichaPage';
import ConstructorasPage from '../pages/ConstructorasPage';
import ObraPage from '../pages/ObraPage';
import SeguimientoPage from '../pages/SeguimientoPage';
import MapaPage from '../pages/MapaPage';
import { FormRelacion } from '../comercial/componentes/FormRelacion';

afterEach(cleanup);
beforeEach(() => {
  guardado.llamadas = [];
  estadoComercial.constructoras = [];
  estadoComercial.relaciones = [];
  estadoComercial.obras = [];
  estadoComercial.contactos = [];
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
describe('obras', () => {
  it('una obra puede tener solo instaladora (constructora sin asignar)', async () => {
    enRuta('/obras/nueva?instaladora=aselec-1', '/obras/:id', <ObraPage />);
    expect(screen.getByRole('list', { name: 'Instaladora eléctrica: seleccionadas' })).toHaveTextContent('PRUEBA Instaladora Uno');
    escribir(/Nombre de la obra/, 'PRUEBA Nave');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ nombre: 'PRUEBA Nave', constructoraIds: [], instaladoraIds: ['aselec-1'], estado: 'EN ESTUDIO' });
  });

  it('una obra puede tener varias empresas', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    enRuta('/obras/nueva?constructora=c1', '/obras/:id', <ObraPage />);
    escribir(/Nombre de la obra/, 'PRUEBA Colegio');
    escribir('Instaladora eléctrica', 'instaladora');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Uno/ }));
    escribir('Instaladora eléctrica', 'instaladora');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Dos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ nombre: 'PRUEBA Colegio', constructoraIds: ['c1'], instaladoraIds: ['aselec-1', 'aiecs-2'] });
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

  it('la ficha muestra obras, jefes de obra e instaladoras', () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.obras = [OBRA];
    estadoComercial.contactos = [JEFE];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    const vistazo = screen.getByRole('navigation', { name: 'De un vistazo' });
    expect(vistazo).toHaveTextContent('1 obras');
    expect(vistazo).toHaveTextContent('1 jefes de obra');
    expect(vistazo).toHaveTextContent('2 instaladoras');
    const jefes = screen.getByRole('region', { name: 'Jefes de obra' });
    expect(within(jefes).getByText('PRUEBA Juan Jefe')).toBeInTheDocument();
    expect(within(jefes).getByRole('link', { name: '📞 600 000 001' })).toHaveAttribute('href', 'tel:600000001');
    expect(within(jefes).getByRole('link', { name: 'PRUEBA Hospital' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Obras' })).toHaveTextContent('Jefe de obra: PRUEBA Juan Jefe');
    // Los contadores son botones: con HashRouter un enlace "#obras" llevaba al mapa.
    expect(within(vistazo).queryAllByRole('link')).toHaveLength(0);
    fireEvent.click(within(vistazo).getByRole('button', { name: /obras/ }));
    expect(screen.getByRole('region', { name: 'Obras' })).toBeInTheDocument();
    // La obra y las instaladoras enlazan a su ficha.
    expect(within(screen.getByRole('region', { name: 'Obras' })).getByRole('link', { name: 'Obra PRUEBA Hospital' })).toHaveAttribute('href', '/obras/o1');
  });

  it('las relaciones registradas enlazan a la instaladora y a la obra', () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.obras = [OBRA];
    estadoComercial.relaciones = [
      { id: 'r1', constructoraId: 'c1', instaladoraId: 'aselec-1', tipo: 'Otra', fuente: 'Acta', estado: 'VERIFICADA', obraId: 'o1' },
    ];
    enRuta('/constructoras/c1', '/constructoras/:id', <EmpresaFichaPage tipo="constructora" />);
    const rel = screen.getByRole('region', { name: 'Relaciones registradas' });
    const enlaces = within(rel).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(enlaces).toEqual(['/instaladoras/aselec-1', '/obras/o1']);
  });

  it('al editar una obra se conservan sus jefes de obra', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    estadoComercial.obras = [OBRA];
    estadoComercial.contactos = [JEFE];
    enRuta('/obras/o1', '/obras/:id', <ObraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar obra' }));
    const deAlfa = screen.getByRole('group', { name: 'Jefes de obra de PRUEBA Construcciones Alfa' });
    expect(within(deAlfa).getByRole('checkbox', { name: /PRUEBA Juan Jefe/ })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ jefeObraIds: ['k1'], instaladoraIds: ['aselec-1'], constructoraIds: ['c1'] });
  });

  it('en la obra se eligen jefes de cada empresa, o se dan de alta a mano (nombre, móvil y correo)', async () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    const pedro: Contacto = { ...JEFE, id: 'k2', nombre: 'PRUEBA Pedro', empresaTipo: 'instaladora', empresaId: 'aselec-1', instaladoraIds: [] };
    estadoComercial.contactos = [JEFE, pedro];
    enRuta('/obras/nueva?instaladora=aselec-1', '/obras/:id', <ObraPage />);
    // Solo salen los jefes de la instaladora elegida.
    const deUno = screen.getByRole('group', { name: 'Jefes de obra de PRUEBA Instaladora Uno' });
    expect(within(deUno).getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.queryByText('PRUEBA Juan Jefe')).not.toBeInTheDocument();
    fireEvent.click(within(deUno).getByRole('checkbox', { name: /PRUEBA Pedro/ }));

    // Alta a mano: solo tres campos.
    fireEvent.click(within(deUno).getByRole('button', { name: '+ Añadir a mano' }));
    const form = screen.getByRole('form', { name: 'Nuevo jefe de obra' });
    expect(within(form).getAllByRole('textbox').length + within(form).queryAllByRole('spinbutton').length).toBeLessThanOrEqual(3);
    fireEvent.change(within(form).getByLabelText(/Nombre/), { target: { value: 'PRUEBA Luis Nuevo' } });
    fireEvent.change(within(form).getByLabelText('Móvil'), { target: { value: '600 111 222' } });
    fireEvent.change(within(form).getByLabelText('Correo electrónico'), { target: { value: 'Luis@Ejemplo.com' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar jefe de obra' }));
    await waitFor(() => expect(guardado.llamadas.find((l) => l.coleccion === 'contactos')).toBeTruthy());
    expect(guardado.llamadas[0].datos).toMatchObject({
      nombre: 'PRUEBA Luis Nuevo', telefonos: ['600 111 222'], emails: ['luis@ejemplo.com'], rol: 'JEFE DE OBRA', empresaTipo: 'instaladora', empresaId: 'aselec-1',
    });

    fireEvent.change(screen.getByLabelText(/Nombre de la obra/), { target: { value: 'PRUEBA Colegio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas.find((l) => l.coleccion === 'obras')).toBeTruthy());
    // El jefe recién creado queda asignado junto al elegido de la lista.
    expect(guardado.llamadas.find((l) => l.coleccion === 'obras')!.datos).toMatchObject({ instaladoraIds: ['aselec-1'], jefeObraIds: ['k2', 'nuevo-contactos'] });
  });

  it('en la obra se importan jefes de la agenda y quedan asignados (solo móvil y correo principales)', async () => {
    enRuta('/obras/nueva?instaladora=aselec-1', '/obras/:id', <ObraPage />);
    const deUno = screen.getByRole('group', { name: 'Jefes de obra de PRUEBA Instaladora Uno' });
    fireEvent.click(within(deUno).getByRole('button', { name: '📱 Importar de mis contactos' }));
    const vcf = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:PRUEBA Ana', 'TEL:611222333', 'TEL:961000000', 'EMAIL:ana@x.es', 'END:VCARD'].join(String.fromCharCode(13, 10));
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([vcf], 'c.vcf', { type: 'text/vcard' })] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 1 jefe de obra' }));
    expect(await screen.findByText('1 jefe de obra importado.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Nombre de la obra/), { target: { value: 'PRUEBA Colegio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas.find((l) => l.coleccion === 'obras')).toBeTruthy());
    expect(guardado.llamadas.find((l) => l.coleccion === 'obras')!.datos).toMatchObject({ jefeObraIds: ['importado-0'] });
  });

  it('una obra admite constructora y instaladora de provincias distintas', async () => {
    estadoComercial.constructoras = [{ ...CONSTRUCTORA, id: 'c2', nombre: 'PRUEBA Constructora Norte', cp: '12001', municipio: 'Castelló de la Plana', provincia: 'Castellón' }];
    enRuta('/obras/nueva', '/obras/:id', <ObraPage />);
    escribir('Constructora', 'castellon');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Constructora Norte.*(Castellón)/ }));
    escribir('Instaladora eléctrica', 'uno');
    fireEvent.click(screen.getByRole('button', { name: /PRUEBA Instaladora Uno/ }));
    escribir(/Nombre de la obra/, 'PRUEBA Obra en Valencia');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ constructoraIds: ['c2'], instaladoraIds: ['aselec-1'] });
  });

  it('la constructora se elige de la lista completa sin escribir, y después su jefe de obra', async () => {
    const mongar: Constructora = { ...CONSTRUCTORA, id: 'c3', nombre: 'PRUEBA MONGAR', ubicacion: undefined };
    estadoComercial.constructoras = [CONSTRUCTORA, mongar];
    estadoComercial.contactos = [JEFE, { ...JEFE, id: 'k3', nombre: 'PRUEBA Marta', empresaId: 'c3' }];
    enRuta('/obras/nueva', '/obras/:id', <ObraPage />);
    const campo = screen.getByLabelText('Constructora').closest('.selector') as HTMLElement;
    fireEvent.click(within(campo).getByRole('button', { name: '▾ Ver todas (2)' }));
    const lista = within(campo).getByRole('list', { name: 'Resultados para Constructora' });
    expect(within(lista).getAllByRole('button').map((b) => b.textContent)).toEqual([
      expect.stringContaining('PRUEBA Construcciones Alfa'),
      expect.stringContaining('PRUEBA MONGAR'),
    ]);
    fireEvent.click(within(lista).getByRole('button', { name: /PRUEBA MONGAR/ }));
    // Aparecen los jefes de obra de esa constructora para marcarlos.
    const deMongar = screen.getByRole('group', { name: 'Jefes de obra de PRUEBA MONGAR' });
    fireEvent.click(within(deMongar).getByRole('checkbox', { name: /PRUEBA Marta/ }));
    escribir(/Nombre de la obra/, 'PRUEBA Biblioteca');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardado.llamadas).toHaveLength(1));
    expect(guardado.llamadas[0].datos).toMatchObject({ constructoraIds: ['c3'], jefeObraIds: ['k3'] });
  });

  it('«Ver todas» solo aparece en listas cortas (hasta 60)', () => {
    enRuta('/obras/nueva', '/obras/:id', <ObraPage />);
    const campo = screen.getByLabelText('Instaladora eléctrica').closest('.selector') as HTMLElement;
    // En pruebas hay pocas instaladoras, así que el botón aparece; en la app real (1.110) no.
    expect(within(campo).queryByRole('button', { name: /Ver todas/ })).toBeInTheDocument();
  });

  it('sin empresa elegida, avisa de que primero hay que elegirla', () => {
    enRuta('/obras/nueva', '/obras/:id', <ObraPage />);
    expect(screen.getByRole('group', { name: 'Jefes de obra' })).toHaveTextContent('Elige primero la constructora o la instaladora');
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
});

describe('ficha de instaladora', () => {
  it('muestra obras, jefes de obra y constructoras, y filtra obras por jefe', () => {
    estadoComercial.constructoras = [CONSTRUCTORA];
    const pedro: Contacto = { ...JEFE, id: 'k2', nombre: 'PRUEBA Pedro', empresaTipo: 'instaladora', empresaId: 'aselec-1', instaladoraIds: [] };
    estadoComercial.contactos = [pedro];
    estadoComercial.obras = [
      { id: 'o1', nombre: 'PRUEBA Hospital', constructoraIds: ['c1'], instaladoraIds: ['aselec-1'], jefeObraIds: ['k2'], estado: 'ADJUDICADA', fuente: 'x' },
      { id: 'o2', nombre: 'PRUEBA Nave sin constructora', constructoraIds: [], instaladoraIds: ['aselec-1'], jefeObraIds: [], estado: 'EN ESTUDIO', fuente: 'x' },
    ];
    enRuta('/instaladoras/aselec-1', '/instaladoras/:id', <EmpresaFichaPage tipo="instaladora" />);
    const vistazo = screen.getByRole('navigation', { name: 'De un vistazo' });
    expect(vistazo).toHaveTextContent('2 obras');
    expect(vistazo).toHaveTextContent('1 jefes de obra');
    expect(vistazo).toHaveTextContent('1 constructoras');
    const obras = screen.getByRole('region', { name: 'Obras' });
    expect(within(obras).getByText('PRUEBA Nave sin constructora')).toBeInTheDocument();
    expect(obras).toHaveTextContent('Constructora: sin asignar');
    fireEvent.click(within(obras).getByRole('button', { name: 'PRUEBA Pedro' }));
    expect(within(obras).queryByText('PRUEBA Nave sin constructora')).not.toBeInTheDocument();
    expect(within(obras).getByText('PRUEBA Hospital')).toBeInTheDocument();
    fireEvent.click(within(obras).getByRole('button', { name: 'Sin jefe' }));
    expect(within(obras).getByText('PRUEBA Nave sin constructora')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Constructoras relacionadas' })).toHaveTextContent('PRUEBA Construcciones Alfa');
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
