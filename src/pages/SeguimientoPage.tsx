import { useMemo, useState } from 'react';
import { provinciasActivas } from '../espacio/espacio';
import { Link, useSearchParams } from 'react-router-dom';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import type { Oportunidad } from '../comercial/tipos';
import { buscarEmpresas } from '../mapa/busqueda';
import { SelectorEmpresa } from '../comercial/componentes/SelectorEmpresa';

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

export function ListaObras() {
  const { obras, constructoras, cargando, error } = useComercial();
  const { empresas } = useEmpresas();
  const [consulta, setConsulta] = useState('');
  const [provincia, setProvincia] = useState('');
  // Empresa elegida: "c:<id>" constructora, "i:<id>" instaladora.
  const [empresa, setEmpresa] = useState<string[]>([]);
  const opciones = useMemo(
    () => [
      ...constructoras.map((c) => ({ id: `c:${c.id}`, nombre: c.nombre, municipio: ['Constructora', c.municipio].filter(Boolean).join(' · ') })),
      ...empresas.map((e) => ({ id: `i:${e.id}`, nombre: e.nombre, municipio: ['Instaladora', e.municipio].filter(Boolean).join(' · ') })),
    ],
    [constructoras, empresas],
  );
  const elegida = empresa[0];
  const lista = useMemo(() => {
    let base = provincia ? obras.filter((o) => o.provincia === provincia) : obras;
    if (elegida) {
      const id = elegida.slice(2);
      base = base.filter((o) => (elegida.startsWith('c:') ? o.constructoraIds : o.instaladoraIds).includes(id));
    }
    return buscarEmpresas(base, consulta);
  }, [obras, provincia, consulta, elegida]);
  const nombreInstaladora = (id: string) => empresas.find((e) => e.id === id)?.nombre ?? id;

  return (
    <>
      <Link className="boton boton-enlace espacio-arriba" to="/obras/nueva">
        + Nueva obra
      </Link>
      {cargando && <p className="nota">Cargando…</p>}
      {error && <p className="error">{error}</p>}
      {obras.length > 0 && (
        <>
          <SelectorEmpresa etiqueta="Obras de una constructora o instaladora" opciones={opciones} seleccionados={empresa} onCambio={setEmpresa} />
          {elegida && (
            <p className="nota">
              {lista.length} obra{lista.length === 1 ? '' : 's'} ·{' '}
              <Link to={`${elegida.startsWith('c:') ? '/constructoras' : '/instaladoras'}/${elegida.slice(2)}`}>Abrir su ficha</Link>
            </p>
          )}
          <input className="campo-busqueda espacio-arriba" type="search" placeholder="Buscar obra o municipio" aria-label="Buscar obra o municipio" value={consulta} onChange={(e) => setConsulta(e.target.value)} />
          <select className="campo-busqueda espacio-arriba" aria-label="Provincia de la obra" value={provincia} onChange={(e) => setProvincia(e.target.value)}>
            <option value="">Todas las provincias</option>
            {provinciasActivas().map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </>
      )}
      {!cargando && lista.length === 0 && <p className="nota vacio">{obras.length ? 'Ninguna obra con estos filtros.' : 'No hay obras registradas.'}</p>}
      <ul className="lista-empresas" aria-label="Obras">
        {lista.map((o) => (
          <li key={o.id}>
            <Link to={`/obras/${o.id}`}>
              <span className="lista-nombre">{o.nombre}</span>
              <span className="lista-detalle">
                {o.provincia && <span className="estado">{o.provincia}</span>}
                {o.municipio && <span>{o.municipio}</span>}
                {o.constructoraIds.map((cid) => (
                  <span key={cid} className="etiqueta-info">{constructoras.find((c) => c.id === cid)?.nombre ?? cid}</span>
                ))}
                {o.instaladoraIds.map((iid) => (
                  <span key={iid} className="etiqueta-info">{nombreInstaladora(iid)}</span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
