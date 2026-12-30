import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import { eliminarEmpresa, guardarConstructora, guardarInstaladora, guardarObra, planEliminacion } from '../comercial/repositorio';
import { cambiaUbicacion, unirDireccion } from '../comercial/direccion';
import { FormEmpresa, type DatosEmpresa } from '../comercial/componentes/FormEmpresa';
import { ContactosEmpresa } from '../comercial/componentes/ContactosEmpresa';
import { SelectorEmpresa } from '../comercial/componentes/SelectorEmpresa';
import { Notas } from '../comercial/componentes/Notas';
import { Recordatorios } from '../comercial/componentes/Recordatorios';
import { BotonRuta } from '../ruta/BotonRuta';
import { enlaceBuscarEmpresa, enlaceComoLlegar, enlaceTelefono, enlaceWeb } from '../mapa/busqueda';
import type { Ubicacion } from '../comercial/tipos';
import type { NombreProvincia } from '../espacio/zonas';
import { Icono } from '../components/Icono';

type Tipo = 'constructora' | 'instaladora';

/** Vista común de una empresa, venga de "constructoras" o de "empresas" (instaladoras). */
interface Vista {
  id: string;
  nombre: string;
  direccion?: string;
  cp?: string;
  municipio?: string;
  provincia?: NombreProvincia;
  vip?: boolean;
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

export default function EmpresaFichaPage({ tipo }: { tipo: Tipo }) {
  const { id = 'nueva' } = useParams();
  const esNueva = id === 'nueva';
  const navegar = useNavigate();
  const [params] = useSearchParams();
  // Alta desde una obra: al terminar se añade a esa obra y se vuelve a ella.
  const obraDestino = esNueva ? params.get('obra') : null;
  const { usuario } = useAuth();
  const { empresas, recargarLocal } = useEmpresas();
  const comercial = useComercial();
  const { constructoras, obras, contactos, cargando } = comercial;
  const otro: Tipo = tipo === 'constructora' ? 'instaladora' : 'constructora';

  const vista = useMemo<Vista | undefined>(() => {
    if (esNueva) return undefined;
    if (tipo === 'constructora') {
      const c = constructoras.find((x) => x.id === id);
      if (!c) return undefined;
      return {
        id: c.id, nombre: c.nombre, direccion: c.direccion, cp: c.cp, municipio: c.municipio, provincia: c.provincia,
        ubicacion: c.ubicacion, comprobada: c.estadoVerificacion === 'VERIFICADA', importada: false, vip: c.vip === true,
        telefono: c.telefono, email: c.email, web: c.web,
        extra: ([['CIF', c.cif], ['Contacto', c.contacto], ['Observaciones', c.observaciones], ['Fuente', c.fuente]] as Array<[string, string | undefined]>).filter((x): x is [string, string] => Boolean(x[1])),
      };
    }
    const e = empresas.find((x) => x.id === id);
    if (!e) return undefined;
    return {
      id: e.id, nombre: e.nombre, direccion: e.direccion, cp: e.cp, municipio: e.municipio, provincia: e.provincia as Vista['provincia'],
      ubicacion: e.lat !== undefined && e.lng !== undefined ? { lat: e.lat, lng: e.lng, origen: 'CartoCiudad (IGN) – portal exacto' } : undefined,
      comprobada: e.estadoVerificacion === 'VERIFICADA', importada: e.fuente === 'ASELEC' || e.fuente === 'AIECS', vip: e.vip === true,
      telefono: e.telefono, email: e.email, web: e.web,
      extra: ([['Actividad', e.actividad !== 'No indicada en la fuente' ? e.actividad : undefined], ['Fuente', e.fuente], ['Aviso', e.duplicado ? `Posible registro duplicado (${e.duplicado.estado.toLowerCase()})` : undefined]] as Array<[string, string | undefined]>).filter((x): x is [string, string] => Boolean(x[1])),
    };
  }, [esNueva, tipo, id, constructoras, empresas]);

  const [editando, setEditando] = useState(false);
  const [filtroJefe, setFiltroJefe] = useState<string>('todas');
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [guardandoVip, setGuardandoVip] = useState(false);
  const [fallo, setFallo] = useState('');

  const guardar = async (d: DatosEmpresa) => {
    const autor = usuario?.email ?? undefined;
    const antes = vista ? unirDireccion(vista) : '';
    const cambiaDireccion = esNueva || unirDireccion(d) !== antes || cambiaUbicacion(d.ubicacion, vista?.ubicacion);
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
          ...(cambiaDireccion ? { geoEstado: d.ubicacion ? 'VERIFICADA' : 'PENDIENTE', geoDetalle: d.ubicacion ? d.ubicacion.origen : 'Sin verificar' } : {}),
          estadoVerificacion: d.comprobada ? 'VERIFICADA' : undefined,
        },
        autor,
      );
      await recargarLocal();
    }
    setEditando(false);
    if (esNueva && obraDestino && (await vincularAObra(nuevoId))) return;
    if (esNueva) navegar(`${RUTA[tipo]}/${nuevoId}`, { replace: true });
  };

  const vincularAObra = async (eid: string) => {
    const obra = obras.find((o) => o.id === obraDestino);
    if (!obra) return false;
    const campo = tipo === 'constructora' ? 'constructoraIds' : 'instaladoraIds';
    const ids = obra[campo] ?? [];
    if (!ids.includes(eid)) await guardarObra(obra.id, { [campo]: [...ids, eid] }, usuario?.email ?? undefined);
    navegar(`/obras/${obra.id}`, { replace: true });
    return true;
  };
  const obraVinculada = obraDestino ? obras.find((o) => o.id === obraDestino) : undefined;

  if (esNueva || editando) {
    return (
      <section className="pagina">
        {esNueva && obraDestino ? <Link to={`/obras/${obraDestino}`}>← Volver a la obra</Link> : esNueva ? <Link to={LISTA[tipo]}>← Volver</Link> : <button type="button" className="enlace-boton" onClick={() => setEditando(false)}>← Volver</button>}
        <h1>{esNueva ? `Nueva ${tipo}` : `Editar ${tipo}`}</h1>
        {obraVinculada && <p className="nota">Se añadirá a la obra «{obraVinculada.nombre}».</p>}
        {esNueva && tipo === 'instaladora' && (
          <div className="formulario-bloque">
            <SelectorEmpresa etiqueta="¿Ya está en el listado? Búscala" opciones={empresas} seleccionados={[]} onCambio={(x) => { if (x[0]) void (obraDestino ? vincularAObra(x[0]).then((ok) => ok || navegar(`/instaladoras/${x[0]}`)) : navegar(`/instaladoras/${x[0]}`)); }} />
            <small className="ayuda">Si no aparece, escríbela a mano debajo.</small>
          </div>
        )}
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
  // Todas las personas registradas en la empresa son sus jefes de obra.
  const jefes = contactos.filter((k) => k.empresaTipo === tipo && k.empresaId === v.id);
  const nombreOtra = (x: string) => (otro === 'instaladora' ? empresas.find((e) => e.id === x)?.nombre : constructoras.find((c) => c.id === x)?.nombre) ?? x;
  const nombreContacto = (x: string) => contactos.find((k) => k.id === x)?.nombre ?? x;
  // Jefes de ESTA empresa en una obra (los de la otra empresa salen en la ficha de la obra).
  const jefesEn = (o: (typeof obras)[number]) => o.jefeObraIds.filter((j) => jefes.some((k) => k.id === j));
  const obrasFiltradas =
    filtroJefe === 'todas' ? obrasDe : filtroJefe === 'sin-jefe' ? obrasDe.filter((o) => jefesEn(o).length === 0) : obrasDe.filter((o) => o.jefeObraIds.includes(filtroJefe));
  const plan = planEliminacion(tipo, v.id, comercial);

  // Marcar o quitar VIP: solo se toca ese campo de la ficha.
  const cambiarVip = async () => {
    setFallo('');
    setGuardandoVip(true);
    try {
      const cambio = { vip: v.vip ? undefined : true };
      if (tipo === 'constructora') await guardarConstructora(v.id, cambio, usuario?.email ?? undefined);
      else {
        await guardarInstaladora(v.id, cambio, usuario?.email ?? undefined);
        await recargarLocal();
      }
    } catch {
      setFallo('No se ha podido guardar el VIP. Comprueba la conexión.');
    } finally {
      setGuardandoVip(false);
    }
  };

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
        {v.vip && (
          <span className="estado estado-vip">
            <Icono nombre="vip" tamano={14} /> VIP
          </span>
        )}
        <span className={`etiqueta-tipo ${tipo === 'constructora' ? 'tipo-constructora' : 'tipo-instaladora'}`}>{tipo === 'constructora' ? 'Constructora' : 'Instaladora eléctrica'}</span>
        <span className={`estado ${v.comprobada ? 'estado-ok' : 'estado-pendiente'}`}>{v.comprobada ? 'Datos comprobados' : 'Sin comprobar'}</span>
        <span className={`estado ${v.ubicacion ? 'estado-ok' : ''}`}>{v.ubicacion ? 'En el mapa' : 'Sin ubicación'}</span>
      </p>
      {unirDireccion(v) && <p className="direccion-linea">{unirDireccion(v)}</p>}
      {v.telefono && <a className="enlace-llamar" href={enlaceTelefono(v.telefono)}><Icono nombre="telefono" /> {v.telefono}</a>}

      <div className="ficha-botones">
        {v.ubicacion && (
          <a className="boton boton-enlace" href={enlaceComoLlegar(v.ubicacion.lat, v.ubicacion.lng)} target="_blank" rel="noopener noreferrer">
            Cómo llegar (Google Maps)
          </a>
        )}
        {!v.ubicacion && (
          <a className="boton boton-enlace" href={enlaceBuscarEmpresa(v)} target="_blank" rel="noopener noreferrer">
            <Icono nombre="mapa" /> Buscar en Google Maps
          </a>
        )}
        {v.ubicacion && <BotonRuta parada={{ id: v.id, tipo, nombre: v.nombre, municipio: v.municipio, lat: v.ubicacion.lat, lng: v.ubicacion.lng }} />}
        <button type="button" className={`boton-secundario-claro boton-vip ${v.vip ? 'boton-vip-activo' : ''}`} aria-pressed={v.vip} disabled={guardandoVip} onClick={() => void cambiarVip()}>
          <Icono nombre="vip" /> {guardandoVip ? 'Guardando…' : v.vip ? 'VIP · quitar' : 'Marcar como VIP'}
        </button>
        {fallo && !confirmarBorrado && <p className="error" role="alert">{fallo}</p>}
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
                  <Icono nombre="obra" cuadro />
                  <span className="tarjeta-obra-cuerpo">
                    <span className="tarjeta-obra-titulo">
                      <strong>{o.nombre}</strong>
                      {o.provincia && <span className="estado">{o.provincia}</span>}
                    </span>
                    {o.municipio && <small><Icono nombre="lugar" tamano={14} /> {o.municipio}</small>}
                    <small><Icono nombre="jefe" tamano={14} /> Jefes: {jefesEn(o).length ? jefesEn(o).map(nombreContacto).join(', ') : 'sin asignar'}</small>
                    <small>
                      {otro === 'instaladora' ? <><Icono nombre="instaladora" tamano={14} /> Instaladora</> : <><Icono nombre="constructora" tamano={14} /> Constructora</>}: {otras.length ? otras.join(', ') : 'sin asignar'}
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

      <Recordatorios entidadTipo={tipo} entidadId={v.id} nombre={v.nombre} />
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
              <li>Sus notas y recordatorios</li>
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
