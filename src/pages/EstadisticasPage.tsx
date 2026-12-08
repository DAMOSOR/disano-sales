import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useComercial } from '../comercial/ComercialContext';
import { fechasUltimaNota } from '../comercial/repositorio';
import { ESTADOS_OBRA } from '../comercial/tipos';
import { Icono, type NombreIcono } from '../components/Icono';
import { useEmpresas } from '../empresas/EmpresasContext';
import {
  clasificadas,
  haceCuanto,
  obrasPorZona,
  provinciasConRanking,
  puntosCalor,
  type CapaCalor,
  type CriterioAtencion,
  type DatosEstadisticas,
} from '../estadisticas/calculos';
import MapaCalor from '../estadisticas/MapaCalor';
import { MarcaVip } from '../ruta/MarcaVip';

const CAPAS: Array<[CapaCalor, NombreIcono, string]> = [
  ['instaladora', 'instaladora', 'Instaladoras'],
  ['constructora', 'constructora', 'Constructoras'],
  ['obra', 'obra', 'Obras activas'],
];
const CRITERIOS: Array<[CriterioAtencion, string]> = [
  [null, 'Sin notas nunca'],
  [3, '+3 meses sin notas'],
  [6, '+6 meses'],
  [12, '+1 año'],
];
const ESTADO_CORTO: Record<(typeof ESTADOS_OBRA)[number], string> = {
  'EN ESTUDIO': 'en estudio',
  'LICITACIÓN PUBLICADA': 'en licitación',
  ADJUDICADA: 'adjudicadas',
  'EN EJECUCIÓN': 'en ejecución',
  FINALIZADA: 'finalizadas',
  DESCARTADA: 'descartadas',
};
const POR_PAGINA = 20;

const desglose = (porEstado: Partial<Record<(typeof ESTADOS_OBRA)[number], number>>) =>
  ESTADOS_OBRA.filter((e) => porEstado[e]).map((e) => `${porEstado[e]} ${ESTADO_CORTO[e]}`).join(' · ');

/** «Estadísticas»: mapa de calor, obras por zona y las mejores del ranking sin atender. */
export default function EstadisticasPage() {
  const { empresas, cargando: cargandoEmpresas } = useEmpresas();
  const { constructoras, obras, cargando: cargandoComercial } = useComercial();
  const cargando = cargandoEmpresas || cargandoComercial;

  return (
    <div className="pagina estadisticas">
      <h1 className="con-icono"><Icono nombre="estadisticas" cuadro /> Estadísticas</h1>
      {cargando && <p className="nota">Cargando datos…</p>}
      <Calor empresas={empresas} constructoras={constructoras} obras={obras} />
      <ObrasPorZona obras={obras} />
      <MejoresSinAtender empresas={empresas} />
    </div>
  );
}

function Calor({ empresas, constructoras, obras }: DatosEstadisticas) {
  const [capas, setCapas] = useState<Set<CapaCalor>>(new Set(['instaladora', 'constructora', 'obra']));
  const [soloVip, setSoloVip] = useState(false);
  const { puntos, sinUbicacion } = useMemo(() => puntosCalor({ empresas, constructoras, obras }, capas, soloVip), [empresas, constructoras, obras, capas, soloVip]);
  const alternar = (c: CapaCalor) =>
    setCapas((x) => {
      const n = new Set(x);
      if (n.has(c)) n.delete(c);
      else n.add(c);
      return n;
    });

  return (
    <section className="bloque" aria-label="Mapa de calor">
      <h2>Mapa de calor</h2>
      <small className="ayuda">Dónde se concentran tus clientes y obras. En rojo, las zonas con más; en azul, con pocas.</small>
      <div className="filtros" role="group" aria-label="Qué se ve en el mapa de calor">
        {CAPAS.map(([c, icono, texto]) => {
          const desactivado = c === 'obra' && soloVip;
          const activo = capas.has(c) && !desactivado;
          return (
            <button key={c} type="button" disabled={desactivado} className={`filtro ${activo ? 'filtro-activo' : ''}`} aria-pressed={activo} onClick={() => alternar(c)}>
              <Icono nombre={icono} /> {texto}
            </button>
          );
        })}
        <button type="button" className={`filtro ${soloVip ? 'filtro-activo' : ''}`} aria-pressed={soloVip} onClick={() => setSoloVip((v) => !v)}>
          <Icono nombre="vip" /> Solo VIP
        </button>
      </div>
      <MapaCalor puntos={puntos} />
      <div className="leyenda-calor" aria-hidden="true">
        <span>Menos</span>
        <span className="leyenda-calor-barra" />
        <span>Más</span>
      </div>
      <p className="nota">
        {puntos.length} en el mapa{sinUbicacion > 0 && ` · ${sinUbicacion} sin ubicación (no salen)`}
      </p>
    </section>
  );
}

function ObrasPorZona({ obras }: { obras: Parameters<typeof obrasPorZona>[0] }) {
  const [soloActivas, setSoloActivas] = useState(true);
  const zonas = useMemo(() => obrasPorZona(obras, soloActivas), [obras, soloActivas]);
  const [elegida, setElegida] = useState<string | null>(null);
  const provincia = zonas.find((z) => z.nombre === elegida) ?? zonas[0];
  const maxProv = Math.max(1, ...zonas.map((z) => z.total));
  const maxMun = Math.max(1, ...(provincia?.municipios ?? []).map((z) => z.total));
  const total = zonas.reduce((s, z) => s + z.total, 0);

  return (
    <section className="bloque" aria-label="Obras por zona">
      <h2>Obras por provincia y municipio</h2>
      <div className="filtros" role="group" aria-label="Qué obras contar">
        <button type="button" className={`filtro ${soloActivas ? 'filtro-activo' : ''}`} aria-pressed={soloActivas} onClick={() => setSoloActivas(true)}>
          Activas
        </button>
        <button type="button" className={`filtro ${!soloActivas ? 'filtro-activo' : ''}`} aria-pressed={!soloActivas} onClick={() => setSoloActivas(false)}>
          Todas
        </button>
      </div>
      {total === 0 ? (
        <p className="nota">{soloActivas ? 'No hay obras activas.' : 'No hay obras dadas de alta.'}</p>
      ) : (
        <>
          <p className="nota">
            {total} {total === 1 ? 'obra' : 'obras'}
            {soloActivas && ' (sin las finalizadas ni descartadas)'}. Toca una provincia para ver sus municipios.
          </p>
          <ul className="barras" aria-label="Obras por provincia">
            {zonas.map((z) => (
              <li key={z.nombre}>
                <button
                  type="button"
                  className={`barra-fila ${z === provincia ? 'barra-elegida' : ''}`}
                  aria-pressed={z === provincia}
                  aria-label={`${z.nombre}: ${z.total} ${z.total === 1 ? 'obra' : 'obras'}`}
                  onClick={() => setElegida(z.nombre)}
                >
                  <span className="barra-nombre">{z.nombre}</span>
                  <span className="barra"><span style={{ width: `${(z.total / maxProv) * 100}%` }} /></span>
                  <strong className="barra-numero">{z.total}</strong>
                  <small className="barra-detalle">{desglose(z.porEstado)}</small>
                </button>
              </li>
            ))}
          </ul>
          {provincia && (
            <>
              <h3>Municipios · {provincia.nombre}</h3>
              <ul className="barras" aria-label={`Obras por municipio en ${provincia.nombre}`}>
                {provincia.municipios.map((m) => (
                  <li key={m.nombre}>
                    <details>
                      <summary className="barra-fila" aria-label={`${m.nombre}: ${m.total} ${m.total === 1 ? 'obra' : 'obras'}`}>
                        <span className="barra-nombre">{m.nombre}</span>
                        <span className="barra barra-municipio"><span style={{ width: `${(m.total / maxMun) * 100}%` }} /></span>
                        <strong className="barra-numero">{m.total}</strong>
                        <small className="barra-detalle">{desglose(m.porEstado)}</small>
                      </summary>
                      <ul className="barra-obras">
                        {m.obras.map((o) => (
                          <li key={o.id}>
                            <Link className="con-icono" to={`/obras/${encodeURIComponent(o.id)}`}>
                              <Icono nombre="obra" tamano={16} /> {o.nombre}
                            </Link>
                            <small> · {ESTADO_CORTO[o.estado].replace(/s$/, '')}</small>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

function MejoresSinAtender({ empresas }: { empresas: Parameters<typeof clasificadas>[0] }) {
  const provincias = useMemo(() => provinciasConRanking(empresas), [empresas]);
  const [provincia, setProvincia] = useState<string | null>(null);
  const prov = provincia && provincias.includes(provincia) ? provincia : provincias[0];
  const [criterio, setCriterio] = useState<CriterioAtencion>(3);
  const [notas, setNotas] = useState<Map<string, number> | null>(null);
  const [error, setError] = useState('');
  const [cuantas, setCuantas] = useState(POR_PAGINA);
  const ahora = useMemo(() => new Date(), []);

  // Las fechas de las notas se leen una vez (solo lectura).
  useEffect(() => {
    let vivo = true;
    fechasUltimaNota()
      .then((n) => vivo && setNotas(n))
      .catch(() => vivo && setError('No se han podido leer las notas.'));
    return () => {
      vivo = false;
    };
  }, []);

  const resultado = useMemo(() => (prov && notas ? clasificadas(empresas, prov, notas, criterio, ahora) : null), [empresas, prov, notas, criterio, ahora]);

  return (
    <section className="bloque" aria-label="Mejores clasificadas sin atender">
      <h2>Mejores clasificadas sin atender</h2>
      <small className="ayuda">
        Por su puesto en el ranking del sector (elEconomista). «Atendida» = con alguna nota en su ficha en el plazo elegido.
      </small>
      {provincias.length === 0 ? (
        <p className="nota">Ninguna instaladora tiene puesto en el ranking.</p>
      ) : (
        <>
          {provincias.length > 1 && (
            <div className="filtros" role="group" aria-label="Provincia del ranking">
              {provincias.map((p) => (
                <button key={p} type="button" className={`filtro ${p === prov ? 'filtro-activo' : ''}`} aria-pressed={p === prov} onClick={() => { setProvincia(p); setCuantas(POR_PAGINA); }}>
                  {p}
                </button>
              ))}
            </div>
          )}
          <small className="ayuda">Solo hay ranking de {provincias.join(', ')}. Las instaladoras de las demás provincias no tienen puesto.</small>
          <div className="filtros" role="group" aria-label="Sin atender">
            {CRITERIOS.map(([c, t]) => (
              <button key={t} type="button" className={`filtro ${criterio === c ? 'filtro-activo' : ''}`} aria-pressed={criterio === c} onClick={() => { setCriterio(c); setCuantas(POR_PAGINA); }}>
                {t}
              </button>
            ))}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {!resultado && !error && <p className="nota">Leyendo notas…</p>}
          {resultado && (
            <>
              <p className="resumen-atencion">
                <strong>{resultado.sinAtender.length}</strong> sin atender · <strong>{resultado.atendidas.length}</strong> atendidas de{' '}
                {resultado.sinAtender.length + resultado.atendidas.length} en el ranking de {prov}
              </p>
              {resultado.sinAtender.length === 0 ? (
                <p className="nota">Todas atendidas en ese plazo.</p>
              ) : (
                <ol className="lista-ranking" aria-label="Sin atender, por puesto en el ranking">
                  {resultado.sinAtender.slice(0, cuantas).map(({ empresa: e, ultimaNota }) => (
                    <li key={e.id} className={e.vip ? 'ranking-vip' : ''}>
                      <span className="ranking-puesto" aria-label={`Puesto ${e.rankingSector}`}>{e.rankingSector}º</span>
                      <div className="ranking-datos">
                        <Link className="con-icono" to={`/instaladoras/${encodeURIComponent(e.id)}`}>
                          <Icono nombre="instaladora" tamano={16} /> {e.nombre}
                        </Link>
                        {e.vip && <MarcaVip />}
                        <small>
                          {[e.municipio, ultimaNota === undefined ? 'Sin notas' : `Última nota ${haceCuanto(ultimaNota, ahora)}`, e.lat === undefined && 'sin ubicación']
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {resultado.sinAtender.length > cuantas && (
                <button type="button" className="boton-secundario-claro" onClick={() => setCuantas((n) => n + POR_PAGINA)}>
                  Ver {Math.min(POR_PAGINA, resultado.sinAtender.length - cuantas)} más
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
