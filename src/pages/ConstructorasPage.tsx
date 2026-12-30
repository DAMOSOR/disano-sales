import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useComercial } from '../comercial/ComercialContext';
import { provinciasActivas } from '../espacio/espacio';
import type { Provincia } from '../mapa/provincia';
import { buscarEmpresas } from '../mapa/busqueda';

type FiltroProvincia = Provincia;

export default function ConstructorasPage() {
  const { constructoras, relaciones, obras, cargando, error } = useComercial();
  const [consulta, setConsulta] = useState('');
  const [provincia, setProvincia] = useState<FiltroProvincia>('todas');

  const filtradas = useMemo(
    () => buscarEmpresas(provincia === 'todas' ? constructoras : constructoras.filter((c) => c.provincia === provincia), consulta),
    [constructoras, provincia, consulta],
  );

  return (
    <section className="pagina">
      <h1>Constructoras</h1>
      <Link className="boton boton-enlace" to="/constructoras/nueva">
        + Nueva constructora
      </Link>

      {cargando && <p className="nota">Cargando…</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {!cargando && !error && constructoras.length === 0 && (
        <p className="nota vacio">
          Todavía no hay constructoras. Puedes añadirlas a mano con el botón de arriba; el listado completo se importará cuando esté disponible.
        </p>
      )}

      {constructoras.length > 0 && (
        <>
          <input
            className="campo-busqueda espacio-arriba"
            type="search"
            placeholder="Buscar constructora o municipio"
            aria-label="Buscar constructora o municipio"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
          />
          <div className="filtros espacio-arriba" role="group" aria-label="Provincia">
            {(['todas', ...provinciasActivas()] as const).map((p) => (
              <button key={p} type="button" className={`filtro ${provincia === p ? 'filtro-activo' : ''}`} aria-pressed={provincia === p} onClick={() => setProvincia(p)}>
                {p === 'todas' ? 'Todas' : p}
              </button>
            ))}
          </div>
          <p className="nota">{filtradas.length} constructoras</p>
          <ul className="lista-empresas" aria-label="Listado de constructoras">
            {filtradas.map((c) => {
              const nRel = relaciones.filter((r) => r.constructoraId === c.id && r.estado !== 'DESCARTADA').length;
              const nObras = obras.filter((o) => o.constructoraIds.includes(c.id)).length;
              return (
                <li key={c.id}>
                  <Link to={`/constructoras/${c.id}`}>
                    <span className="lista-nombre">{c.nombre}</span>
                    <span className="lista-detalle">
                      {[c.municipio, c.provincia].filter(Boolean).join(' · ')}
                      {!c.ubicacion && <span className="etiqueta-sin-ubicacion">sin ubicación</span>}
                      {c.estadoVerificacion !== 'VERIFICADA' && <span className="etiqueta-dup">sin verificar</span>}
                      {nRel > 0 && <span className="etiqueta-info">{nRel} instaladora{nRel > 1 ? 's' : ''}</span>}
                      {nObras > 0 && <span className="etiqueta-info">{nObras} obra{nObras > 1 ? 's' : ''}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
