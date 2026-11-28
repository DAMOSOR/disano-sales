import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import { guardarObra } from '../comercial/repositorio';
import { ESTADOS_OBRA, PROVINCIAS, type EstadoObra, type Obra } from '../comercial/tipos';
import { validarObra, type Errores } from '../comercial/validacion';
import { CamposFormulario, aValores, numeroOpcional, type Campo } from '../comercial/componentes/Formulario';
import { SelectorEmpresa } from '../comercial/componentes/SelectorEmpresa';
import { Notas } from '../comercial/componentes/Notas';

const CAMPOS: Campo[] = [
  { nombre: 'nombre', etiqueta: 'Nombre de la obra', obligatorio: true },
  { nombre: 'direccion', etiqueta: 'Dirección' },
  { nombre: 'municipio', etiqueta: 'Municipio' },
  { nombre: 'provincia', etiqueta: 'Provincia', tipo: 'select', opciones: PROVINCIAS, opcionVacia: '— Elige —' },
  { nombre: 'promotor', etiqueta: 'Organismo promotor' },
  { nombre: 'importe', etiqueta: 'Importe o presupuesto (€)', tipo: 'numero', ayuda: 'Solo si se conoce por una fuente.' },
  { nombre: 'fechaAdjudicacion', etiqueta: 'Fecha de adjudicación', tipo: 'fecha' },
  { nombre: 'estado', etiqueta: 'Estado de la obra', tipo: 'select', opciones: ESTADOS_OBRA },
  { nombre: 'fuente', etiqueta: 'Fuente de información', obligatorio: true },
  { nombre: 'enlaceExpediente', etiqueta: 'Enlace al expediente', tipo: 'url' },
  { nombre: 'observaciones', etiqueta: 'Observaciones comerciales', tipo: 'textarea' },
];

const euros = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export default function ObraPage() {
  const { id = 'nueva' } = useParams();
  const [params] = useSearchParams();
  const esNueva = id === 'nueva';
  const navegar = useNavigate();
  const { usuario } = useAuth();
  const { empresas } = useEmpresas();
  const { obras, constructoras, oportunidades, contactos, cargando } = useComercial();
  const actual = esNueva ? undefined : obras.find((o) => o.id === id);

  const [editando, setEditando] = useState(esNueva);
  const [valores, setValores] = useState<Record<string, string>>({ estado: 'EN ESTUDIO' });
  const [constructoraIds, setConstructoraIds] = useState<string[]>([]);
  const [instaladoraIds, setInstaladoraIds] = useState<string[]>([]);
  const [jefeObraIds, setJefeObraIds] = useState<string[]>([]);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState('');

  const empezarEdicion = (o?: Obra) => {
    setValores({ estado: 'EN ESTUDIO', ...aValores(o ?? {}) });
    setConstructoraIds(o?.constructoraIds ?? (params.get('constructora') ? [params.get('constructora')!] : []));
    setInstaladoraIds(o?.instaladoraIds ?? []);
    setJefeObraIds(o?.jefeObraIds ?? []);
    setErrores({});
    setEditando(true);
  };
  useEffect(() => {
    if (esNueva) empezarEdicion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esNueva]);

  const guardar = async () => {
    const datos: Omit<Obra, 'id'> = {
      nombre: valores.nombre ?? '',
      municipio: valores.municipio || undefined,
      provincia: (valores.provincia || undefined) as Obra['provincia'],
      direccion: valores.direccion || undefined,
      constructoraIds,
      instaladoraIds,
      jefeObraIds,
      promotor: valores.promotor || undefined,
      importe: numeroOpcional(valores.importe),
      fechaAdjudicacion: valores.fechaAdjudicacion || undefined,
      estado: (valores.estado as EstadoObra) ?? 'EN ESTUDIO',
      fuente: valores.fuente ?? '',
      enlaceExpediente: valores.enlaceExpediente || undefined,
      observaciones: valores.observaciones || undefined,
    };
    const e = validarObra(datos);
    setErrores(e);
    if (Object.keys(e).length) return;
    setGuardando(true);
    setFallo('');
    try {
      const nuevoId = await guardarObra(esNueva ? null : id, datos, usuario?.email ?? undefined);
      setEditando(false);
      if (esNueva) navegar(`/obras/${nuevoId}`, { replace: true });
    } catch {
      setFallo('No se ha podido guardar. Comprueba la conexión.');
    } finally {
      setGuardando(false);
    }
  };

  if (!esNueva && !actual) {
    return (
      <section className="pagina">
        <Link to="/seguimiento?pestana=obras">← Obras</Link>
        <p className="nota">{cargando ? 'Cargando…' : 'No se encuentra esta obra.'}</p>
      </section>
    );
  }

  if (editando) {
    return (
      <section className="pagina">
        <Link to="/seguimiento?pestana=obras" onClick={() => !esNueva && setEditando(false)}>
          ← Volver
        </Link>
        <h1>{esNueva ? 'Nueva obra' : 'Editar obra'}</h1>
        <form
          className="formulario-bloque"
          aria-label="Datos de la obra"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <CamposFormulario campos={CAMPOS.slice(0, 4)} valores={valores} errores={errores} onCambio={(k, v) => setValores((x) => ({ ...x, [k]: v }))} />
          <SelectorEmpresa etiqueta="Constructoras" multiple opciones={constructoras} seleccionados={constructoraIds} onCambio={setConstructoraIds} />
          <SelectorEmpresa
            etiqueta="Jefes de obra"
            multiple
            opciones={contactos.filter((k) => k.rol === 'JEFE DE OBRA' && (k.empresaTipo !== 'constructora' || constructoraIds.includes(k.empresaId ?? '') || jefeObraIds.includes(k.id)))}
            seleccionados={jefeObraIds}
            onCambio={setJefeObraIds}
          />
          {constructoraIds.length > 0 && contactos.every((k) => !(k.rol === 'JEFE DE OBRA' && constructoraIds.includes(k.empresaId ?? ''))) && (
            <small className="ayuda">Esta constructora aún no tiene jefes de obra: añádelos desde su ficha.</small>
          )}
          <SelectorEmpresa etiqueta="Instaladoras eléctricas" multiple opciones={empresas} seleccionados={instaladoraIds} onCambio={setInstaladoraIds} />
          <CamposFormulario campos={CAMPOS.slice(4)} valores={valores} errores={errores} onCambio={(k, v) => setValores((x) => ({ ...x, [k]: v }))} />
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
  const o = actual;
  const opsDe = oportunidades.filter((p) => p.obraId === o.id);
  return (
    <section className="pagina">
      <Link to="/seguimiento?pestana=obras">← Obras</Link>
      <h1>{o.nombre}</h1>
      <p>
        <span className="estado">{o.estado}</span>
      </p>
      <dl className="ficha-datos">
        {o.direccion && (<><dt>Dirección</dt><dd>{o.direccion}</dd></>)}
        {(o.municipio || o.provincia) && (<><dt>Municipio</dt><dd>{[o.municipio, o.provincia].filter(Boolean).join(' · ')}</dd></>)}
        {o.promotor && (<><dt>Promotor</dt><dd>{o.promotor}</dd></>)}
        {o.importe !== undefined && (<><dt>Importe</dt><dd>{euros(o.importe)}</dd></>)}
        {o.fechaAdjudicacion && (<><dt>Adjudicación</dt><dd>{o.fechaAdjudicacion}</dd></>)}
        <dt>Fuente</dt><dd>{o.fuente}</dd>
        {o.enlaceExpediente && (<><dt>Expediente</dt><dd><a href={o.enlaceExpediente} target="_blank" rel="noopener noreferrer">Abrir expediente</a></dd></>)}
        {o.observaciones && (<><dt>Observaciones</dt><dd>{o.observaciones}</dd></>)}
      </dl>
      <button type="button" className="boton-secundario-claro" onClick={() => empezarEdicion(o)}>
        Editar obra
      </button>

      <section className="bloque" aria-label="Empresas de la obra">
        <h2>Empresas de la obra</h2>
        <h3>Constructoras</h3>
        {o.constructoraIds.length === 0 ? <p className="nota">Ninguna.</p> : (
          <ul className="lista-simple">
            {o.constructoraIds.map((cid) => (
              <li key={cid}><Link to={`/constructoras/${cid}`}>{constructoras.find((c) => c.id === cid)?.nombre ?? cid}</Link></li>
            ))}
          </ul>
        )}
        <h3>Jefes de obra</h3>
        {o.jefeObraIds.length === 0 ? <p className="nota">Ninguno.</p> : (
          <ul className="lista-simple">
            {o.jefeObraIds.map((jid) => {
              const k = contactos.find((x) => x.id === jid);
              return (
                <li key={jid}>
                  {k?.nombre ?? jid}
                  {k?.telefonos[0] && <> · <a href={`tel:${k.telefonos[0].replace(/[^d+]/g, '')}`}>{k.telefonos[0]}</a></>}
                </li>
              );
            })}
          </ul>
        )}
        <h3>Instaladoras eléctricas</h3>
        {o.instaladoraIds.length === 0 ? <p className="nota">Ninguna.</p> : (
          <ul className="lista-simple">
            {o.instaladoraIds.map((iid) => {
              const e = empresas.find((x) => x.id === iid);
              return <li key={iid}>{e?.nombre ?? iid}{e?.municipio && <small> · {e.municipio}</small>}</li>;
            })}
          </ul>
        )}
      </section>

      <section className="bloque" aria-label="Oportunidades de la obra">
        <h2>Oportunidades de iluminación</h2>
        {opsDe.length === 0 ? <p className="nota">Ninguna registrada.</p> : (
          <ul className="lista-simple">
            {opsDe.map((p) => (
              <li key={p.id}><Link to={`/oportunidades/${p.id}`}>{p.estado} · potencial {p.potencial.toLowerCase()}</Link></li>
            ))}
          </ul>
        )}
        <Link className="boton-secundario-claro" to={`/oportunidades/nueva?obra=${encodeURIComponent(o.id)}`}>
          + Nueva oportunidad en esta obra
        </Link>
      </section>

      <Notas entidadTipo="obra" entidadId={o.id} />
    </section>
  );
}
