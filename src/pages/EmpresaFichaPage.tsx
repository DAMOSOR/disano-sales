import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import { eliminarEmpresa, guardarConstructora, guardarInstaladora, planEliminacion } from '../comercial/repositorio';
import { empresasRelacionadas } from '../comercial/resumenConstructora';
import { unirDireccion } from '../comercial/direccion';
import { FormEmpresa, type DatosEmpresa } from '../comercial/componentes/FormEmpresa';
import { ContactosEmpresa } from '../comercial/componentes/ContactosEmpresa';
import { ListaRelaciones } from '../comercial/componentes/ListaRelaciones';
import { Notas } from '../comercial/componentes/Notas';
import { enlaceComoLlegar, enlaceTelefono, enlaceWeb } from '../mapa/busqueda';
import type { Ubicacion } from '../comercial/tipos';

type Tipo = 'constructora' | 'instaladora';

/** Vista común de una empresa, venga de "constructoras" o de "empresas" (instaladoras). */
interface Vista {
  id: string;
  nombre: string;
  direccion?: string;
  cp?: string;
  municipio?: string;
  provincia?: 'Valencia' | 'Castellón';
  ubicacion?: Ubicacion;
  comprobada: boolean;
  importada: boolean;
  extra: Array<[string, string]>;
  telefono?: string;
  email?: string;
  web?: string;
}

const RUTA: Record<Tipo, string> = { constructora: '/constructoras', instaladora: '/instaladoras' };
const LISTA: Record<Tipo, string> = { constructora: '/constructoras', instaladora: '/empresas' };
const irA = (id: string) => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });

export default function EmpresaFichaPage({ tipo }: { tipo: Tipo }) {
  const { id = 'nueva' } = useParams();
  const esNueva = id === 'nueva';
  const navegar = useNavigate();
  const { usuario } = useAuth();
  const { empresas, recargarLocal } = useEmpresas();
  const comercial = useComercial();
  const { constructoras, obras, contactos, relaciones, cargando } = comercial;
  const otro: Tipo = tipo === 'constructora' ? 'instaladora' : 'constructora';

  const vista = useMemo<Vista | undefined>(() => {
    if (esNueva) return undefined;
    if (tipo === 'constructora') {
      const c = constructoras.find((x) => x.id === id);
      if (!c) return undefined;
      return {
        id: c.id, nombre: c.nombre, direccion: c.direccion, cp: c.cp, municipio: c.municipio, provincia: c.provincia,
        ubicacion: c.ubicacion, comprobada: c.estadoVerificacion === 'VERIFICADA', importada: false,
        telefono: c.telefono, email: c.email, web: c.web,
        extra: ([['CIF', c.cif], ['Contacto', c.contacto], ['Observaciones', c.observaciones], ['Fuente', c.fuente]] as Array<[string, string | undefined]>).filter((x): x is [string, string] => Boolean(x[1])),
      };
    }
    const e = empresas.find((x) => x.id === id);
    if (!e) return undefined;
    return {
      id: e.id, nombre: e.nombre, direccion: e.direccion, cp: e.cp, municipio: e.municipio, provincia: e.provincia as Vista['provincia'],
      ubicacion: e.lat !== undefined && e.lng !== undefined ? { lat: e.lat, lng: e.lng, origen: 'CartoCiudad (IGN) – portal exacto' } : undefined,
      comprobada: e.estadoVerificacion === 'VERIFICADA', importada: e.fuente === 'ASELEC' || e.fuente === 'AIECS',
      telefono: e.telefono, email: e.email, web: e.web,
      extra: ([['Actividad', e.actividad !== 'No indicada en la fuente' ? e.actividad : undefined], ['Fuente', e.fuente], ['Aviso', e.duplicado ? `Posible registro duplicado (${e.duplicado.estado.toLowerCase()})` : undefined]] as Array<[string, string | undefined]>).filter((x): x is [string, string] => Boolean(x[1])),
    };
  }, [esNueva, tipo, id, constructoras, empresas]);

  const [editando, setEditando] = useState(false);
  const [filtroJefe, setFiltroJefe] = useState<string>('todas');
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [fallo, setFallo] = useState('');

  const guardar = async (d: DatosEmpresa) => {
    const autor = usuario?.email ?? undefined;
    const antes = vista ? unirDireccion(vista) : '';
    const cambiaDireccion = esNueva || unirDireccion(d) !== antes || Boolean(d.ubicacion) !== Boolean(vista?.ubicacion);
    // Solo se envía lo que cambia: lo que no aparece en el formulario se conserva.
    const direccion = cambiaDireccion
      ? { direccion: d.direccion, cp: d.cp, municipio: d.municipio, provincia: d.provincia, ubicacion: d.ubicacion }
      : {};
    let nuevoId: string;
    if (tipo === 'constructora') {
      nuevoId = await guardarConstructora(
        esNueva ? null : id,
        { nombre: d.nombre, ...direccion, estadoVerificacion: d.comprobada ? 'VERIFICADA' : 'PENDIENTE DE VERIFICAR', ...(esNueva ? { fuente: 'Alta manual' } : {}) },
        autor,
      );
    } else {
      nuevoId = await guardarInstaladora(
        esNueva ? null : id,
        {
          nombre: d.nombre,
          ...direccion,
          ...(cambiaDireccion ? { geoEstado: d.ubicacion ? 'VERIFICADA' : 'PENDIENTE', geoDetalle: d.ubicacion ? 'Verificada en la app (portal exacto)' : 'Sin verificar' } : {}),
          estadoVerificacion: d.comprobada ? 'VERIFICADA' : undefined,
        },
        autor,
      );
      await recargarLocal();
    }
    setEditando(false);
    if (esNueva) navegar(`${RUTA[tipo]}/${nuevoId}`, { replace: true });
  };

  if (esNueva || editando) {
    return (
      <section className="pagina">
        {esNueva ? <Link to={LISTA[tipo]}>← Volver</Link> : <button type="button" className="enlace-boton" onClick={() => setEditando(false)}>← Volver</button>}
        <h1>{esNueva ? `Nueva ${tipo}` : `Editar ${tipo}`}</h1>
        <FormEmpresa tipo={tipo} inicial={vista} onGuardar={guardar} onCancelar={esNueva ? undefined : () => setEditando(false)} />
      </section>
    );
  }

  if (!vista) {
    return (
      <section className="pagina">
        <Link to={LISTA[tipo]}>← Volver</Link>
        <p className="nota">{cargando ? 'Cargando…' : `No se encuentra esta ${tipo}.`}</p>
      </section>
    );
  }

  const v = vista;
  const campoObra = tipo === 'constructora' ? 'constructoraIds' : 'instaladoraIds';
  const obrasDe = obras.filter((o) => o[campoObra].includes(v.id));
  const personas = contactos.filter((k) => k.empresaTipo === tipo && k.empresaId === v.id);
  // Todas las personas registradas en la empresa son sus jefes de obra.
  const jefes = personas;
  const vinculadas = empresasRelacionadas(tipo, v.id, relaciones, obras, contactos);
  const nombreOtra = (x: string) => (otro === 'instaladora' ? empresas.find((e) => e.id === x)?.nombre : constructoras.find((c) => c.id === x)?.nombre) ?? x;
  const nombreContacto = (x: string) => contactos.find((k) => k.id === x)?.nombre ?? x;
  const obrasFiltradas =
    filtroJefe === 'todas' ? obrasDe : filtroJefe === 'sin-jefe' ? obrasDe.filter((o) => o.jefeObraIds.length === 0) : obrasDe.filter((o) => o.jefeObraIds.includes(filtroJefe));
  const plan = planEliminacion(tipo, v.id, comercial);

  const borrar = async () => {
    setBorrando(true);
    setFallo('');
    try {
      await eliminarEmpresa(tipo, v.id, plan, v.importada);
      if (tipo === 'instaladora') await recargarLocal();
      navegar(LISTA[tipo], { replace: true });
    } catch {
      setFallo('No se ha podido eliminar. Comprueba la conexión.');
      setBorrando(false);
    }
  };

  return (
    <section className="pagina">
      <Link to={LISTA[tipo]}>← {tipo === 'constructora' ? 'Constructoras' : 'Instaladoras'}</Link>
      <h1>{v.nombre}</h1>
      <p className="etiquetas">
        <span className={`etiqueta-tipo ${tipo === 'constructora' ? 'tipo-constructora' : 'tipo-instaladora'}`}>{tipo === 'constructora' ? 'Constructora' : 'Instaladora eléctrica'}</span>
        <span className={`estado ${v.comprobada ? 'estado-ok' : 'estado-pendiente'}`}>{v.comprobada ? 'Datos comprobados' : 'Sin comprobar'}</span>
        <span className={`estado ${v.ubicacion ? 'estado-ok' : ''}`}>{v.ubicacion ? 'En el mapa' : 'Sin ubicación'}</span>
      </p>
      {unirDireccion(v) && <p className="direccion-linea">{unirDireccion(v)}</p>}
      {v.telefono && <a className="enlace-llamar" href={enlaceTelefono(v.telefono)}>📞 {v.telefono}</a>}

      <div className="ficha-botones">
        {v.ubicacion && (
          <a className="boton boton-enlace" href={enlaceComoLlegar(v.ubicacion.lat, v.ubicacion.lng)} target="_blank" rel="noopener noreferrer">
            Cómo llegar (Google Maps)
          </a>
        )}
        <div className="botones-dos">
          {v.ubicacion && (
            <Link className="boton-secundario-claro" to={`/mapa?${tipo === 'constructora' ? 'constructora' : 'empresa'}=${encodeURIComponent(v.id)}`}>
              Ver en el mapa
            </Link>
          )}
          <button type="button" className="boton-secundario-claro" onClick={() => setEditando(true)}>
            Editar
          </button>
        </div>
      </div>

      <nav className="vistazo" aria-label="De un vistazo">
        {/* Botones, no enlaces "#…": con HashRouter un "#obras" cambiaría de pantalla. */}
        <button type="button" onClick={() => irA('obras')}><strong>{obrasDe.length}</strong> obras</button>
        <button type="button" onClick={() => irA(`contactos-${tipo}`)}><strong>{jefes.length}</strong> jefes de obra</button>
        <button type="button" onClick={() => irA('relacionadas')}><strong>{vinculadas.length}</strong> {otro === 'instaladora' ? 'instaladoras' : 'constructoras'}</button>
      </nav>

      <section className="bloque" id="obras" aria-label="Obras">
        <h2>Obras ({obrasDe.length})</h2>
        {jefes.length > 0 && obrasDe.length > 0 && (
          <div className="filtros" role="group" aria-label="Filtrar por jefe de obra">
            {[['todas', 'Todas'], ...jefes.map((j) => [j.id, j.nombre]), ['sin-jefe', 'Sin jefe']].map(([valor, texto]) => (
              <button key={valor} type="button" className={`filtro ${filtroJefe === valor ? 'filtro-activo' : ''}`} aria-pressed={filtroJefe === valor} onClick={() => setFiltroJefe(valor)}>
                {texto}
              </button>
            ))}
          </div>
        )}
        {obrasFiltradas.length === 0 && <p className="nota">{obrasDe.length ? 'Ninguna con este filtro.' : 'Sin obras registradas.'}</p>}
        <ul className="lista-obras">
          {obrasFiltradas.map((o) => {
            const otras = (otro === 'instaladora' ? o.instaladoraIds : o.constructoraIds).map(nombreOtra);
            return (
              <li key={o.id}>
                {/* Toda la tarjeta es pulsable y lleva a la ficha de la obra. */}
                <Link className="tarjeta-obra" to={`/obras/${o.id}`} aria-label={`Obra ${o.nombre}`}>
                  <span className="tarjeta-obra-icono" aria-hidden="true">🏗️</span>
                  <span className="tarjeta-obra-cuerpo">
                    <span className="tarjeta-obra-titulo">
                      <strong>{o.nombre}</strong>
                      <span className="estado">{o.estado}</span>
                    </span>
                    {o.municipio && <small>📍 {o.municipio}</small>}
                    <small>👷 Jefe de obra: {o.jefeObraIds.length ? o.jefeObraIds.map(nombreContacto).join(', ') : 'sin asignar'}</small>
                    <small>
                      {otro === 'instaladora' ? '⚡ Instaladora' : '🏢 Constructora'}: {otras.length ? otras.join(', ') : 'sin asignar'}
                    </small>
                  </span>
                  <span className="tarjeta-obra-flecha" aria-hidden="true">›</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <Link className="boton-secundario-claro" to={`/obras/nueva?${tipo}=${encodeURIComponent(v.id)}`}>
          + Nueva obra
        </Link>
      </section>

      <ContactosEmpresa empresaTipo={tipo} empresaId={v.id} titulo="Jefes de obra" />

      <section className="bloque" id="relacionadas" aria-label={otro === 'instaladora' ? 'Instaladoras relacionadas' : 'Constructoras relacionadas'}>
        <h2>
          {otro === 'instaladora' ? 'Instaladoras' : 'Constructoras'} relacionadas ({vinculadas.length})
        </h2>
        {vinculadas.length === 0 && <p className="nota">Ninguna todavía. Se añaden al asignar obras.</p>}
        <ul className="lista-contactos">
          {vinculadas.map((x) => (
            <li key={x.id}>
              <div className="contacto-cabecera">
                <Link to={`${RUTA[otro]}/${x.id}`}><strong>{nombreOtra(x.id)}</strong></Link>
                {x.verificada && <span className="estado estado-ok">VERIFICADA</span>}
              </div>
              <small>{x.vias.join(' · ')}</small>
            </li>
          ))}
        </ul>
        <details className="desplegable">
          <summary>Relaciones registradas</summary>
          <ListaRelaciones lado={tipo} entidadId={v.id} />
        </details>
      </section>

      {(v.extra.length > 0 || v.email || v.web) && (
        <details className="desplegable">
          <summary>Más datos</summary>
          <dl className="ficha-datos">
            {v.email && (<><dt>Email</dt><dd><a href={`mailto:${v.email}`}>{v.email}</a></dd></>)}
            {v.web && (<><dt>Web</dt><dd><a href={enlaceWeb(v.web)} target="_blank" rel="noopener noreferrer">{v.web}</a></dd></>)}
            {v.extra.map(([k, x]) => (<Fragment key={k}><dt>{k}</dt><dd>{x}</dd></Fragment>))}
          </dl>
        </details>
      )}

      <Notas entidadTipo={tipo} entidadId={v.id} />

      <section className="bloque zona-peligro" aria-label="Eliminar">
        {!confirmarBorrado ? (
          <button type="button" className="boton-peligro" onClick={() => setConfirmarBorrado(true)}>
            Eliminar {tipo}
          </button>
        ) : (
          <div className="confirmar" role="alertdialog" aria-label={`¿Eliminar ${v.nombre}?`}>
            <p>
              <strong>¿Eliminar «{v.nombre}»?</strong> No se puede deshacer. También se eliminarán:
            </p>
            <ul>
              <li>{plan.contactoIds.length} contactos / jefes de obra</li>
              <li>{plan.obrasEliminar.length} obras que solo son suyas</li>
              <li>{plan.relacionIds.length} relaciones registradas y sus notas</li>
              {plan.obrasDesvincular.length > 0 && <li>{plan.obrasDesvincular.length} obras compartidas se conservan para la otra empresa</li>}
            </ul>
            {v.importada && <p className="ayuda">Al venir de {tipo === 'instaladora' ? 'ASELEC/AIECS' : 'un listado'}, queda marcada como eliminada para que no vuelva a aparecer.</p>}
            {fallo && <p className="error">{fallo}</p>}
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
