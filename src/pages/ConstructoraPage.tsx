import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useComercial } from '../comercial/ComercialContext';
import { guardarConstructora } from '../comercial/repositorio';
import { ESTADOS_VERIFICACION, PROVINCIAS, type Constructora, type Ubicacion } from '../comercial/tipos';
import { validarConstructora, type Errores } from '../comercial/validacion';
import { verificarDireccion } from '../comercial/verificarDireccion';
import { CamposFormulario, aValores, type Campo } from '../comercial/componentes/Formulario';
import { ListaRelaciones } from '../comercial/componentes/ListaRelaciones';
import { Notas } from '../comercial/componentes/Notas';
import { enlaceComoLlegar, enlaceTelefono, enlaceWeb } from '../mapa/busqueda';

const CAMPOS: Campo[] = [
  { nombre: 'nombre', etiqueta: 'Nombre o razón social', obligatorio: true },
  { nombre: 'cif', etiqueta: 'CIF', ayuda: 'Solo si consta en una fuente.' },
  { nombre: 'direccion', etiqueta: 'Dirección', ayuda: 'Calle y número, p. ej. «C/ Colón, 12».' },
  { nombre: 'cp', etiqueta: 'Código postal' },
  { nombre: 'municipio', etiqueta: 'Municipio' },
  { nombre: 'provincia', etiqueta: 'Provincia', tipo: 'select', opciones: PROVINCIAS, opcionVacia: '— Elige —' },
  { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'tel' },
  { nombre: 'email', etiqueta: 'Email', tipo: 'email' },
  { nombre: 'web', etiqueta: 'Página web', tipo: 'url' },
  { nombre: 'contacto', etiqueta: 'Persona de contacto' },
  { nombre: 'fuente', etiqueta: 'Fuente de procedencia', obligatorio: true, ayuda: 'De dónde salen estos datos (web, tarjeta, listado…).' },
  { nombre: 'estadoVerificacion', etiqueta: 'Estado de verificación de los datos', tipo: 'select', opciones: ESTADOS_VERIFICACION },
  { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea' },
];
const CAMPOS_DIRECCION = ['direccion', 'cp', 'municipio'];

export default function ConstructoraPage() {
  const { id = 'nueva' } = useParams();
  const esNueva = id === 'nueva';
  const navegar = useNavigate();
  const { usuario } = useAuth();
  const { constructoras, obras, cargando } = useComercial();
  const actual = esNueva ? undefined : constructoras.find((c) => c.id === id);

  const [editando, setEditando] = useState(esNueva);
  const [valores, setValores] = useState<Record<string, string>>({ estadoVerificacion: 'PENDIENTE DE VERIFICAR' });
  const [ubicacion, setUbicacion] = useState<Ubicacion | undefined>();
  const [avisoUbicacion, setAvisoUbicacion] = useState('');
  const [verificando, setVerificando] = useState(false);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState('');

  const empezarEdicion = (c?: Constructora) => {
    setValores({ estadoVerificacion: 'PENDIENTE DE VERIFICAR', ...aValores(c ?? {}) });
    setUbicacion(c?.ubicacion);
    setAvisoUbicacion('');
    setErrores({});
    setFallo('');
    setEditando(true);
  };
  useEffect(() => {
    if (esNueva) empezarEdicion();
  }, [esNueva]);

  const cambiar = (k: string, v: string) => {
    setValores((x) => ({ ...x, [k]: v }));
    // Si cambia la dirección, la ubicación anterior deja de ser válida.
    if (CAMPOS_DIRECCION.includes(k) && ubicacion) {
      setUbicacion(undefined);
      setAvisoUbicacion('Has cambiado la dirección: vuelve a verificarla para que aparezca en el mapa.');
    }
  };

  const verificar = async () => {
    setVerificando(true);
    setAvisoUbicacion('');
    try {
      const r = await verificarDireccion(valores.direccion, valores.cp, valores.municipio);
      if (r.ok) {
        setUbicacion(r.ubicacion);
        setAvisoUbicacion(`Dirección verificada: ${r.detalle}`);
      } else {
        setUbicacion(undefined);
        setAvisoUbicacion(r.motivo);
      }
    } catch {
      setAvisoUbicacion('No se ha podido consultar el servicio del IGN. Inténtalo más tarde.');
    } finally {
      setVerificando(false);
    }
  };

  const guardar = async () => {
    const datos = { ...valores, ubicacion } as unknown as Omit<Constructora, 'id'>;
    const e = validarConstructora(datos);
    setErrores(e);
    if (Object.keys(e).length) return;
    setGuardando(true);
    setFallo('');
    try {
      const nuevoId = await guardarConstructora(esNueva ? null : id, datos, usuario?.email ?? undefined);
      setEditando(false);
      if (esNueva) navegar(`/constructoras/${nuevoId}`, { replace: true });
    } catch {
      setFallo('No se ha podido guardar. Comprueba la conexión.');
    } finally {
      setGuardando(false);
    }
  };

  if (!esNueva && !actual) {
    return (
      <section className="pagina">
        <Link to="/constructoras">← Constructoras</Link>
        <p className="nota">{cargando ? 'Cargando…' : 'No se encuentra esta constructora.'}</p>
      </section>
    );
  }

  if (editando) {
    return (
      <section className="pagina">
        <Link to={esNueva ? '/constructoras' : `/constructoras/${id}`} onClick={() => setEditando(esNueva)}>
          ← Volver
        </Link>
        <h1>{esNueva ? 'Nueva constructora' : 'Editar constructora'}</h1>
        <form
          className="formulario-bloque"
          aria-label="Datos de la constructora"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <CamposFormulario campos={CAMPOS} valores={valores} errores={errores} onCambio={cambiar} />
          <div className="bloque-ubicacion">
            <p className="nota">
              Ubicación en el mapa: <strong>{ubicacion ? 'verificada' : 'sin verificar'}</strong>
            </p>
            <button type="button" className="boton-secundario-claro" onClick={() => void verificar()} disabled={verificando}>
              {verificando ? 'Verificando…' : 'Verificar dirección'}
            </button>
            {avisoUbicacion && <p className="ayuda" role="status">{avisoUbicacion}</p>}
          </div>
          {fallo && <p className="error">{fallo}</p>}
          <div className="botones-fila">
            <button type="submit" className="boton" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
            {!esNueva && (
              <button type="button" className="boton-secundario-claro" onClick={() => setEditando(false)}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>
    );
  }

  // Recién creada: el documento llega de Firestore un instante después de guardar.
  if (!actual) return <section className="pagina"><p className="nota">Guardando…</p></section>;
  const c = actual;
  const obrasDe = obras.filter((o) => o.constructoraIds.includes(c.id));
  const lugar = [c.cp, c.municipio, c.provincia].filter(Boolean).join(' · ');
  return (
    <section className="pagina">
      <Link to="/constructoras">← Constructoras</Link>
      <h1>{c.nombre}</h1>
      <p className="nota">
        {c.estadoVerificacion === 'VERIFICADA' ? 'Datos verificados' : 'Datos pendientes de verificar'} · Fuente: {c.fuente}
      </p>
      <dl className="ficha-datos">
        {c.cif && (<><dt>CIF</dt><dd>{c.cif}</dd></>)}
        {c.direccion && (<><dt>Dirección</dt><dd>{c.direccion}</dd></>)}
        {lugar && (<><dt>Municipio</dt><dd>{lugar}</dd></>)}
        {c.telefono && (<><dt>Teléfono</dt><dd><a href={enlaceTelefono(c.telefono)}>{c.telefono}</a></dd></>)}
        {c.email && (<><dt>Email</dt><dd><a href={`mailto:${c.email}`}>{c.email}</a></dd></>)}
        {c.web && (<><dt>Web</dt><dd><a href={enlaceWeb(c.web)} target="_blank" rel="noopener noreferrer">{c.web}</a></dd></>)}
        {c.contacto && (<><dt>Contacto</dt><dd>{c.contacto}</dd></>)}
        {c.observaciones && (<><dt>Observaciones</dt><dd>{c.observaciones}</dd></>)}
      </dl>
      <div className="ficha-botones">
        {c.ubicacion ? (
          <>
            <a className="boton boton-enlace" href={enlaceComoLlegar(c.ubicacion.lat, c.ubicacion.lng)} target="_blank" rel="noopener noreferrer">
              Cómo llegar (Google Maps)
            </a>
            <Link className="boton-secundario-claro" to={`/mapa?constructora=${encodeURIComponent(c.id)}`}>
              Ver en el mapa
            </Link>
          </>
        ) : (
          <p className="nota">Ubicación sin verificar: no aparece en el mapa.</p>
        )}
        <button type="button" className="boton-secundario-claro" onClick={() => empezarEdicion(c)}>
          Editar datos
        </button>
      </div>

      <ListaRelaciones lado="constructora" entidadId={c.id} />

      <section className="bloque" aria-label="Obras relacionadas">
        <h2>Obras relacionadas</h2>
        {obrasDe.length === 0 ? (
          <p className="nota">Sin obras registradas.</p>
        ) : (
          <ul className="lista-simple">
            {obrasDe.map((o) => (
              <li key={o.id}>
                <Link to={`/obras/${o.id}`}>{o.nombre}</Link> <span className="estado">{o.estado}</span>
              </li>
            ))}
          </ul>
        )}
        <Link className="boton-secundario-claro" to={`/obras/nueva?constructora=${encodeURIComponent(c.id)}`}>
          + Nueva obra de esta constructora
        </Link>
      </section>

      <Notas entidadTipo="constructora" entidadId={c.id} />
    </section>
  );
}
