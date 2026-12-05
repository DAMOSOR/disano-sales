import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import { anadirJefesObra, eliminarObra, guardarObra, quitarJefesObra } from '../comercial/repositorio';
import { cambiaUbicacion, unirDireccion } from '../comercial/direccion';
import type { Obra } from '../comercial/tipos';
import { FormEmpresa, type DatosEmpresa } from '../comercial/componentes/FormEmpresa';
import { SelectorEmpresa } from '../comercial/componentes/SelectorEmpresa';
import { FormContacto } from '../comercial/componentes/FormContacto';
import { ImportarContactos } from '../comercial/componentes/ImportarContactos';
import { Notas } from '../comercial/componentes/Notas';
import { Recordatorios } from '../comercial/componentes/Recordatorios';
import { BotonRuta } from '../ruta/BotonRuta';
import { enlaceComoLlegar, enlaceTelefono } from '../mapa/busqueda';
import { Icono } from '../components/Icono';

type TipoEmpresa = 'constructora' | 'instaladora';
const CAMPO = { constructora: 'constructoraIds', instaladora: 'instaladoraIds' } as const;
const RUTA = { constructora: '/constructoras', instaladora: '/instaladoras' } as const;
const FALLO = 'No se ha podido guardar. Comprueba la conexión.';

/**
 * Obra: nombre, dirección y provincia. Una o varias constructoras e instaladoras (o ninguna),
 * y los jefes de obra separados según la empresa a la que pertenecen.
 */
export default function ObraPage() {
  const { id = 'nueva' } = useParams();
  const [params] = useSearchParams();
  const esNueva = id === 'nueva';
  const navegar = useNavigate();
  const { usuario } = useAuth();
  const { empresas } = useEmpresas();
  const { obras, constructoras, cargando } = useComercial();
  const actual = esNueva ? undefined : obras.find((o) => o.id === id);
  const autor = usuario?.email ?? undefined;

  const [editando, setEditando] = useState(esNueva);
  const [anadiendo, setAnadiendo] = useState<TipoEmpresa | null>(null);
  const [elegida, setElegida] = useState<string[]>([]);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [fallo, setFallo] = useState('');

  const guardarDatos = async (d: DatosEmpresa) => {
    const direccion = { direccion: d.direccion, cp: d.cp, municipio: d.municipio, provincia: d.provincia, ubicacion: d.ubicacion };
    if (esNueva) {
      const nuevoId = await guardarObra(
        null,
        {
          nombre: d.nombre,
          ...direccion,
          constructoraIds: params.get('constructora') ? [params.get('constructora')!] : [],
          instaladoraIds: params.get('instaladora') ? [params.get('instaladora')!] : [],
          jefeObraIds: [],
          estado: 'EN ESTUDIO',
          fuente: 'Alta manual',
        },
        autor,
      );
      setEditando(false);
      navegar(`/obras/${nuevoId}`, { replace: true });
      return;
    }
    const a = actual!;
    const cambiaDireccion =
      unirDireccion(d) !== unirDireccion(a) || cambiaUbicacion(d.ubicacion, a.ubicacion) || d.provincia !== a.provincia;
    // Solo se envía lo que cambia: el resto de datos de la obra se conserva.
    await guardarObra(id, { nombre: d.nombre, ...(cambiaDireccion ? direccion : {}) }, autor);
    setEditando(false);
  };

  if (editando) {
    return (
      <section className="pagina">
        <button type="button" className="enlace-boton" onClick={() => (esNueva ? navegar(-1) : setEditando(false))}>
          ← Volver
        </button>
        <h1>{esNueva ? 'Nueva obra' : 'Editar obra'}</h1>
        <FormEmpresa
          tipo="obra"
          inicial={actual && { nombre: actual.nombre, direccion: actual.direccion, cp: actual.cp, municipio: actual.municipio, provincia: actual.provincia, ubicacion: actual.ubicacion }}
          onGuardar={guardarDatos}
          onCancelar={esNueva ? undefined : () => setEditando(false)}
        />
        {esNueva && <p className="ayuda">Después de guardar podrás añadir constructoras, instaladoras y jefes de obra.</p>}
      </section>
    );
  }

  if (!actual) {
    return (
      <section className="pagina">
        <Link to="/obras">← Obras</Link>
        <p className="nota">{cargando ? 'Cargando…' : 'No se encuentra esta obra.'}</p>
      </section>
    );
  }

  const o = actual;
  const nombreDe = (tipo: TipoEmpresa, eid: string) =>
    (tipo === 'constructora' ? constructoras.find((c) => c.id === eid)?.nombre : empresas.find((e) => e.id === eid)?.nombre) ?? eid;

  const anadirEmpresa = async (tipo: TipoEmpresa, eid: string | undefined) => {
    if (!eid) return;
    setFallo('');
    try {
      await guardarObra(o.id, { [CAMPO[tipo]]: [...o[CAMPO[tipo]], eid] }, autor);
      setAnadiendo(null);
      setElegida([]);
    } catch {
      setFallo(FALLO);
    }
  };

  const borrar = async () => {
    setBorrando(true);
    setFallo('');
    try {
      await eliminarObra(o.id);
      navegar('/obras', { replace: true });
    } catch {
      setFallo('No se ha podido eliminar. Comprueba la conexión.');
      setBorrando(false);
    }
  };

  const seccion = (tipo: TipoEmpresa) => {
    const ids = o[CAMPO[tipo]];
    const plural = tipo === 'constructora' ? 'Constructoras' : 'Instaladoras';
    const opciones = (tipo === 'constructora' ? constructoras : empresas).filter((x) => !ids.includes(x.id));
    return (
      <section className={`bloque seccion-${tipo}`} aria-label={`${plural} de la obra`}>
        <h2 className="con-icono">
          <Icono nombre={tipo} cuadro /> {plural} ({ids.length})
        </h2>
        {ids.length === 0 && <p className="nota">{tipo === 'constructora' ? 'Sin constructora asignada.' : 'Sin instaladora adjudicada.'}</p>}
        {ids.map((eid) => (
          <BloqueEmpresa key={eid} obra={o} tipo={tipo} empresaId={eid} nombre={nombreDe(tipo, eid)} onFallo={setFallo} />
        ))}
        {anadiendo === tipo ? (
          <div className="formulario-bloque">
            <SelectorEmpresa etiqueta={`Busca la ${tipo}`} opciones={opciones} seleccionados={elegida} onCambio={setElegida} />
            <div className="botones-fila">
              <button type="button" className="boton" disabled={elegida.length === 0} onClick={() => void anadirEmpresa(tipo, elegida[0])}>
                + Añadir {tipo}
              </button>
              <button type="button" className="boton-secundario-claro" onClick={() => { setAnadiendo(null); setElegida([]); }}>
                Cancelar
              </button>
            </div>
            {elegida.length === 0 && <small className="ayuda">Toca una de la lista para elegirla y después pulsa «+ Añadir {tipo}».</small>}
            <Link className="boton-secundario-claro" to={`${RUTA[tipo]}/nueva?obra=${encodeURIComponent(o.id)}`}>
              ¿No está? Crear nueva {tipo}
            </Link>
          </div>
        ) : (
          <button type="button" className="boton-secundario-claro" onClick={() => { setAnadiendo(tipo); setElegida([]); }}>
            + Añadir {tipo}
          </button>
        )}
      </section>
    );
  };

  return (
    <section className="pagina">
      <Link to="/obras">← Obras</Link>
      <h1>{o.nombre}</h1>
      <p className="etiquetas">
        <span className="etiqueta-tipo tipo-obra">Obra</span>
        {o.provincia && <span className="estado">{o.provincia}</span>}
        <span className={`estado ${o.ubicacion ? 'estado-ok' : ''}`}>{o.ubicacion ? 'En el mapa' : 'Sin ubicación'}</span>
      </p>
      {unirDireccion(o) && <p className="direccion-linea">{unirDireccion(o)}</p>}
      {o.ubicacion?.origen.startsWith('Marcada') && (
        <p className="nota">
          <Icono nombre="lugar" /> Punto marcado en el mapa: {o.ubicacion.lat.toFixed(6)}, {o.ubicacion.lng.toFixed(6)}
        </p>
      )}
      <div className="ficha-botones">
        {o.ubicacion && (
          <a className="boton boton-enlace" href={enlaceComoLlegar(o.ubicacion.lat, o.ubicacion.lng)} target="_blank" rel="noopener noreferrer">
            Cómo llegar (Google Maps)
          </a>
        )}
        {o.ubicacion && <BotonRuta parada={{ id: o.id, tipo: 'obra', nombre: o.nombre, municipio: o.municipio, lat: o.ubicacion.lat, lng: o.ubicacion.lng }} />}
        <div className="botones-dos">
          {o.ubicacion && (
            <Link className="boton-secundario-claro" to={`/mapa?obra=${encodeURIComponent(o.id)}`}>
              Ver en el mapa
            </Link>
          )}
          <button type="button" className="boton-secundario-claro" onClick={() => setEditando(true)}>
            Editar
          </button>
        </div>
      </div>
      {fallo && <p className="error" role="alert">{fallo}</p>}

      {seccion('constructora')}
      {seccion('instaladora')}

      {o.observaciones && <p className="nota">Observaciones: {o.observaciones}</p>}
      <Recordatorios entidadTipo="obra" entidadId={o.id} nombre={o.nombre} />
      <Notas entidadTipo="obra" entidadId={o.id} />

      <section className="bloque zona-peligro" aria-label="Eliminar">
        {!confirmarBorrado ? (
          <button type="button" className="boton-peligro" onClick={() => setConfirmarBorrado(true)}>
            Eliminar obra
          </button>
        ) : (
          <div className="confirmar" role="alertdialog" aria-label={`¿Eliminar ${o.nombre}?`}>
            <p>
              <strong>¿Eliminar la obra «{o.nombre}»?</strong> No se puede deshacer. Se borran la obra, sus notas y sus recordatorios; las empresas y los jefes de obra no se borran.
            </p>
            <div className="botones-fila">
              <button type="button" className="boton-peligro" disabled={borrando} onClick={() => void borrar()}>
                {borrando ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
              <button type="button" className="boton-secundario-claro" onClick={() => setConfirmarBorrado(false)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}

/** Una empresa dentro de la obra, con SUS jefes de obra asignados a esta obra. */
function BloqueEmpresa({ obra, tipo, empresaId, nombre, onFallo }: { obra: Obra; tipo: TipoEmpresa; empresaId: string; nombre: string; onFallo: (m: string) => void }) {
  const { usuario } = useAuth();
  const { contactos } = useComercial();
  const [modo, setModo] = useState<'mano' | 'importar' | null>(null);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const suyos = contactos.filter((k) => k.empresaTipo === tipo && k.empresaId === empresaId);
  const asignados = suyos.filter((k) => obra.jefeObraIds.includes(k.id));
  const libres = suyos.filter((k) => !obra.jefeObraIds.includes(k.id));
  const hacer = (p: Promise<unknown>) => p.catch(() => onFallo(FALLO));

  const quitarEmpresa = () =>
    hacer(
      guardarObra(
        obra.id,
        { [CAMPO[tipo]]: obra[CAMPO[tipo]].filter((x) => x !== empresaId), jefeObraIds: obra.jefeObraIds.filter((j) => !suyos.some((k) => k.id === j)) },
        usuario?.email ?? undefined,
      ),
    );

  return (
    <div className={`empresa-obra empresa-obra-${tipo}`} role="group" aria-label={`${tipo === 'constructora' ? 'Constructora' : 'Instaladora'} ${nombre}`}>
      <div className="empresa-obra-cabecera">
        <Link to={`${RUTA[tipo]}/${empresaId}`}>
          <strong>{nombre}</strong> ›
        </Link>
        <button type="button" className="enlace-boton" onClick={() => setConfirmarQuitar(true)}>
          Quitar
        </button>
      </div>
      {confirmarQuitar && (
        <div className="confirmar" role="alertdialog" aria-label={`¿Quitar ${nombre} de la obra?`}>
          <p>¿Quitar a {nombre} de esta obra? Sus jefes de obra dejarán de estar asignados a ella (no se borran).</p>
          <div className="botones-fila">
            <button type="button" className="boton-peligro" onClick={() => void quitarEmpresa()}>
              Sí, quitar
            </button>
            <button type="button" className="boton-secundario-claro" onClick={() => setConfirmarQuitar(false)}>
              No
            </button>
          </div>
        </div>
      )}
      <p className="empresa-obra-sub">Jefes de obra de {nombre}</p>
      {asignados.length === 0 && <small className="ayuda">Sin jefe de obra asignado.</small>}
      <ul className="jefes-lista" aria-label={`Jefes de obra de ${nombre} en esta obra`}>
        {asignados.map((k) => (
          <li key={k.id}>
            <span className="jefe-nombre">{k.nombre}</span>
            {k.telefonos[0] && <a href={enlaceTelefono(k.telefonos[0])} aria-label={`Llamar a ${k.nombre}`}><Icono nombre="telefono" /></a>}
            {k.emails[0] && <a href={`mailto:${k.emails[0]}`} aria-label={`Correo a ${k.nombre}`}><Icono nombre="correo" /></a>}
            <button type="button" className="enlace-boton" aria-label={`Quitar a ${k.nombre} de esta obra`} onClick={() => void hacer(quitarJefesObra(obra.id, [k.id]))}>
              <Icono nombre="cerrar" />
            </button>
          </li>
        ))}
      </ul>
      {libres.length > 0 && (
        <div className="jefes-libres">
          <small>Ya registrados en {nombre}:</small>
          {libres.map((k) => (
            <button key={k.id} type="button" className="filtro" onClick={() => void hacer(anadirJefesObra(obra.id, [k.id]))}>
              + {k.nombre}
            </button>
          ))}
        </div>
      )}
      {modo === 'mano' ? (
        <FormContacto empresaTipo={tipo} empresaId={empresaId} onCerrar={() => setModo(null)} onGuardado={(jid) => void hacer(anadirJefesObra(obra.id, [jid]))} />
      ) : modo === 'importar' ? (
        <ImportarContactos empresaTipo={tipo} empresaId={empresaId} onCerrar={() => setModo(null)} onImportados={(ids) => void hacer(anadirJefesObra(obra.id, ids))} />
      ) : (
        <div className="botones-fila">
          <button type="button" className="boton-secundario-claro" onClick={() => setModo('importar')}>
            <Icono nombre="movil" /> De mis contactos
          </button>
          <button type="button" className="boton-secundario-claro" onClick={() => setModo('mano')}>
            + Jefe a mano
          </button>
        </div>
      )}
    </div>
  );
}
