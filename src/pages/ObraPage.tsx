import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import { guardarObra } from '../comercial/repositorio';
import { ESTADOS_OBRA, type EstadoObra, type Obra } from '../comercial/tipos';
import { SelectorEmpresa } from '../comercial/componentes/SelectorEmpresa';
import { Notas } from '../comercial/componentes/Notas';
import { FormContacto } from '../comercial/componentes/FormContacto';
import { ImportarContactos } from '../comercial/componentes/ImportarContactos';
import { enlaceTelefono } from '../mapa/busqueda';

/**
 * Obra: puede tener solo constructora, solo instaladora o ambas, y uno o varios jefes de obra.
 * El formulario solo guarda sus propios campos; los datos anteriores (importe, promotor…) se conservan.
 */
export default function ObraPage() {
  const { id = 'nueva' } = useParams();
  const [params] = useSearchParams();
  const esNueva = id === 'nueva';
  const navegar = useNavigate();
  const { usuario } = useAuth();
  const { empresas } = useEmpresas();
  const { obras, constructoras, contactos, oportunidades, cargando } = useComercial();
  const actual = esNueva ? undefined : obras.find((o) => o.id === id);

  const [editando, setEditando] = useState(esNueva);
  const [nombre, setNombre] = useState('');
  const [municipio, setMunicipio] = useState('');
  const [estado, setEstado] = useState<EstadoObra>('EN ESTUDIO');
  const [observaciones, setObservaciones] = useState('');
  const [constructoraIds, setConstructoraIds] = useState<string[]>(params.get('constructora') ? [params.get('constructora')!] : []);
  const [instaladoraIds, setInstaladoraIds] = useState<string[]>(params.get('instaladora') ? [params.get('instaladora')!] : []);
  const [jefeObraIds, setJefeObraIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  // Alta de un jefe de obra desde la obra: en qué empresa y cómo (a mano o desde la agenda).
  const [alta, setAlta] = useState<{ clave: string; modo: 'mano' | 'importar' } | null>(null);

  const empezarEdicion = (o: Obra) => {
    setNombre(o.nombre);
    setMunicipio(o.municipio ?? '');
    setEstado(o.estado);
    setObservaciones(o.observaciones ?? '');
    setConstructoraIds(o.constructoraIds);
    setInstaladoraIds(o.instaladoraIds);
    setJefeObraIds(o.jefeObraIds);
    setError('');
    setEditando(true);
  };

  // Empresas elegidas en la obra: de cada una salen sus jefes de obra registrados.
  const empresasObra = [
    ...constructoraIds.map((cid) => ({ tipo: 'constructora' as const, id: cid, nombre: constructoras.find((c) => c.id === cid)?.nombre ?? cid })),
    ...instaladoraIds.map((iid) => ({ tipo: 'instaladora' as const, id: iid, nombre: empresas.find((e) => e.id === iid)?.nombre ?? iid })),
  ];
  const jefesDe = (tipo: string, empresaId: string) => contactos.filter((k) => k.empresaTipo === tipo && k.empresaId === empresaId);
  // Jefes ya asignados que no son de ninguna empresa elegida (se conservan salvo que se desmarquen).
  const jefesSueltos = jefeObraIds.filter((jid) => !empresasObra.some((e) => jefesDe(e.tipo, e.id).some((k) => k.id === jid)));
  const marcarJefe = (jid: string, si: boolean) => setJefeObraIds((xs) => (si ? (xs.includes(jid) ? xs : [...xs, jid]) : xs.filter((x) => x !== jid)));
  const casillaJefe = (jid: string) => {
    const k = contactos.find((x) => x.id === jid);
    return (
      <label key={jid} className="casilla">
        <input type="checkbox" checked={jefeObraIds.includes(jid)} onChange={(e) => marcarJefe(jid, e.target.checked)} />{' '}
        <span>
          {k?.nombre ?? jid}
          {k?.telefonos[0] && <small> · {k.telefonos[0]}</small>}
        </span>
      </label>
    );
  };

  const guardar = async () => {
    if (!nombre.trim()) {
      setError('Escribe el nombre de la obra.');
      return;
    }
    setError('');
    setGuardando(true);
    try {
      const nuevoId = await guardarObra(
        esNueva ? null : id,
        {
          nombre,
          municipio: municipio || undefined,
          estado,
          observaciones: observaciones || undefined,
          constructoraIds,
          instaladoraIds,
          jefeObraIds,
          ...(esNueva ? { fuente: 'Alta manual' } : {}),
        },
        usuario?.email ?? undefined,
      );
      setEditando(false);
      if (esNueva) navegar(`/obras/${nuevoId}`, { replace: true });
    } catch {
      setError('No se ha podido guardar. Comprueba la conexión.');
    } finally {
      setGuardando(false);
    }
  };

  if (editando) {
    return (
      <section className="pagina">
        {esNueva ? <button type="button" className="enlace-boton" onClick={() => navegar(-1)}>← Volver</button> : <button type="button" className="enlace-boton" onClick={() => setEditando(false)}>← Volver</button>}
        <h1>{esNueva ? 'Nueva obra' : 'Editar obra'}</h1>
        <form
          className="formulario-bloque"
          aria-label="Datos de la obra"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <div className="campo">
            <label htmlFor="obra-nombre">
              Nombre de la obra <span className="obligatorio">*</span>
            </label>
            <input id="obra-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="obra-municipio">Municipio</label>
            <input id="obra-municipio" value={municipio} onChange={(e) => setMunicipio(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="obra-estado">Estado</label>
            <select id="obra-estado" value={estado} onChange={(e) => setEstado(e.target.value as EstadoObra)}>
              {ESTADOS_OBRA.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <SelectorEmpresa etiqueta="Constructora" multiple opciones={constructoras} seleccionados={constructoraIds} onCambio={setConstructoraIds} />
          <SelectorEmpresa etiqueta="Instaladora eléctrica" multiple opciones={empresas} seleccionados={instaladoraIds} onCambio={setInstaladoraIds} />
          <fieldset className="campo grupo-jefes" aria-label="Jefes de obra">
            <legend>Jefes de obra</legend>
            {empresasObra.length === 0 && <small className="ayuda">Elige primero la constructora o la instaladora: aquí saldrán sus jefes de obra.</small>}
            {empresasObra.map((emp) => {
              const clave = `${emp.tipo}:${emp.id}`;
              const suyos = jefesDe(emp.tipo, emp.id);
              return (
                <div key={clave} className="jefes-empresa" role="group" aria-label={`Jefes de obra de ${emp.nombre}`}>
                  <strong>{emp.nombre}</strong>
                  {suyos.length === 0 && <small className="ayuda">Sin jefes de obra registrados.</small>}
                  {suyos.map((k) => casillaJefe(k.id))}
                  {alta?.clave === clave ? (
                    alta.modo === 'mano' ? (
                      <FormContacto empresaTipo={emp.tipo} empresaId={emp.id} onCerrar={() => setAlta(null)} onGuardado={(jid) => marcarJefe(jid, true)} />
                    ) : (
                      <ImportarContactos empresaTipo={emp.tipo} empresaId={emp.id} onCerrar={() => setAlta(null)} onImportados={(ids) => ids.forEach((jid) => marcarJefe(jid, true))} />
                    )
                  ) : (
                    <div className="botones-fila">
                      <button type="button" className="boton-secundario-claro" onClick={() => setAlta({ clave, modo: 'mano' })}>
                        + Añadir a mano
                      </button>
                      <button type="button" className="boton-secundario-claro" onClick={() => setAlta({ clave, modo: 'importar' })}>
                        📱 Importar de mis contactos
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {jefesSueltos.length > 0 && (
              <div className="jefes-empresa" role="group" aria-label="Otros jefes asignados">
                <strong>Otros asignados</strong>
                {jefesSueltos.map(casillaJefe)}
              </div>
            )}
          </fieldset>
          <div className="campo">
            <label htmlFor="obra-observaciones">Observaciones</label>
            <textarea id="obra-observaciones" rows={3} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="boton" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      </section>
    );
  }

  if (!actual) {
    return (
      <section className="pagina">
        <Link to="/seguimiento?pestana=obras">← Obras</Link>
        <p className="nota">{cargando ? 'Cargando…' : esNueva ? 'Guardando…' : 'No se encuentra esta obra.'}</p>
      </section>
    );
  }

  const o = actual;
  const opsDe = oportunidades.filter((p) => p.obraId === o.id);
  return (
    <section className="pagina">
      <Link to="/seguimiento?pestana=obras">← Obras</Link>
      <h1>{o.nombre}</h1>
      <p className="etiquetas">
        <span className="estado">{o.estado}</span>
        {o.municipio && <span>{o.municipio}</span>}
      </p>
      {o.observaciones && <p>{o.observaciones}</p>}
      <button type="button" className="boton-secundario-claro" onClick={() => empezarEdicion(o)}>
        Editar obra
      </button>

      <section className="bloque" aria-label="Empresas de la obra">
        <h3>Constructora</h3>
        {o.constructoraIds.length === 0 ? <p className="nota">Sin asignar.</p> : (
          <ul className="lista-simple">
            {o.constructoraIds.map((cid) => (
              <li key={cid}><Link to={`/constructoras/${cid}`}>{constructoras.find((c) => c.id === cid)?.nombre ?? cid}</Link></li>
            ))}
          </ul>
        )}
        <h3>Instaladora eléctrica</h3>
        {o.instaladoraIds.length === 0 ? <p className="nota">Sin asignar.</p> : (
          <ul className="lista-simple">
            {o.instaladoraIds.map((iid) => {
              const e = empresas.find((x) => x.id === iid);
              return <li key={iid}><Link to={`/instaladoras/${iid}`}>{e?.nombre ?? iid}</Link>{e?.municipio && <small> · {e.municipio}</small>}</li>;
            })}
          </ul>
        )}
        <h3>Jefes de obra</h3>
        {o.jefeObraIds.length === 0 ? <p className="nota">Sin asignar.</p> : (
          <ul className="lista-simple">
            {o.jefeObraIds.map((jid) => {
              const k = contactos.find((x) => x.id === jid);
              return (
                <li key={jid}>
                  {k?.nombre ?? jid}
                  {k?.telefonos[0] && <> · <a href={enlaceTelefono(k.telefonos[0])}>📞 {k.telefonos[0]}</a></>}
                  {k?.emails[0] && <> · <a href={`mailto:${k.emails[0]}`}>✉️ {k.emails[0]}</a></>}
                </li>
              );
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
