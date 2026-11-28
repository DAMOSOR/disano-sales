import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import { ESTADOS_OBRA, type Oportunidad } from '../comercial/tipos';
import { buscarEmpresas } from '../mapa/busqueda';

const CERRADAS = ['GANADA', 'PERDIDA', 'DESCARTADA'];

/** Seguimiento comercial: oportunidades de iluminación y obras. */
export default function SeguimientoPage() {
  const [params, setParams] = useSearchParams();
  const pestana = params.get('pestana') === 'obras' ? 'obras' : 'oportunidades';
  return (
    <section className="pagina">
      <h1>Seguimiento</h1>
      <div className="pestanas" role="tablist">
        <button type="button" role="tab" aria-selected={pestana === 'oportunidades'} className={`filtro ${pestana === 'oportunidades' ? 'filtro-activo' : ''}`} onClick={() => setParams({})}>
          Oportunidades
        </button>
        <button type="button" role="tab" aria-selected={pestana === 'obras'} className={`filtro ${pestana === 'obras' ? 'filtro-activo' : ''}`} onClick={() => setParams({ pestana: 'obras' })}>
          Obras
        </button>
      </div>
      {pestana === 'obras' ? <ListaObras /> : <ListaOportunidades />}
    </section>
  );
}

function ListaOportunidades() {
  const { oportunidades, obras, constructoras, cargando, error } = useComercial();
  const { empresas } = useEmpresas();
  const [verCerradas, setVerCerradas] = useState(false);
  const titulo = (p: Oportunidad) =>
    obras.find((o) => o.id === p.obraId)?.nombre ??
    constructoras.find((c) => c.id === p.constructoraId)?.nombre ??
    empresas.find((e) => e.id === p.instaladoraId)?.nombre ??
    'Oportunidad';
  // Primero las que tienen próxima acción más cercana; las sin fecha, al final.
  const lista = useMemo(
    () =>
      oportunidades
        .filter((p) => verCerradas || !CERRADAS.includes(p.estado))
        .sort((a, b) => (a.fechaProximaAccion ?? '9999').localeCompare(b.fechaProximaAccion ?? '9999')),
    [oportunidades, verCerradas],
  );
  const hoy = new Date().toISOString().slice(0, 10);

  return (
    <>
      <Link className="boton boton-enlace espacio-arriba" to="/oportunidades/nueva">
        + Nueva oportunidad
      </Link>
      {cargando && <p className="nota">Cargando…</p>}
      {error && <p className="error">{error}</p>}
      <label className="casilla">
        <input type="checkbox" checked={verCerradas} onChange={(e) => setVerCerradas(e.target.checked)} /> Ver también ganadas, perdidas y descartadas
      </label>
      {!cargando && lista.length === 0 && <p className="nota vacio">No hay oportunidades {verCerradas ? '' : 'abiertas'}.</p>}
      <ul className="lista-empresas" aria-label="Oportunidades">
        {lista.map((p) => (
          <li key={p.id}>
            <Link to={`/oportunidades/${p.id}`}>
              <span className="lista-nombre">{titulo(p)}</span>
              <span className="lista-detalle">
                <span className="estado">{p.estado}</span>
                <span className="etiqueta-info">potencial {p.potencial.toLowerCase()}</span>
                {p.proximaAccion && <span>{p.proximaAccion}</span>}
                {p.fechaProximaAccion && (
                  <span className={p.fechaProximaAccion < hoy ? 'error' : ''}>{p.fechaProximaAccion < hoy ? `Vencida: ${p.fechaProximaAccion}` : p.fechaProximaAccion}</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function ListaObras() {
  const { obras, constructoras, cargando, error } = useComercial();
  const [consulta, setConsulta] = useState('');
  const [estado, setEstado] = useState('');
  const lista = useMemo(() => buscarEmpresas(estado ? obras.filter((o) => o.estado === estado) : obras, consulta), [obras, estado, consulta]);

  return (
    <>
      <Link className="boton boton-enlace espacio-arriba" to="/obras/nueva">
        + Nueva obra
      </Link>
      {cargando && <p className="nota">Cargando…</p>}
      {error && <p className="error">{error}</p>}
      {obras.length > 0 && (
        <>
          <input className="campo-busqueda espacio-arriba" type="search" placeholder="Buscar obra o municipio" aria-label="Buscar obra o municipio" value={consulta} onChange={(e) => setConsulta(e.target.value)} />
          <select className="campo-busqueda espacio-arriba" aria-label="Estado de la obra" value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            {ESTADOS_OBRA.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </>
      )}
      {!cargando && lista.length === 0 && <p className="nota vacio">No hay obras registradas.</p>}
      <ul className="lista-empresas" aria-label="Obras">
        {lista.map((o) => (
          <li key={o.id}>
            <Link to={`/obras/${o.id}`}>
              <span className="lista-nombre">{o.nombre}</span>
              <span className="lista-detalle">
                <span className="estado">{o.estado}</span>
                {o.municipio && <span>{o.municipio}</span>}
                {o.constructoraIds.map((cid) => (
                  <span key={cid} className="etiqueta-info">{constructoras.find((c) => c.id === cid)?.nombre ?? cid}</span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
