import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useComercial } from '../comercial/ComercialContext';
import { fechasUltimaNota } from '../comercial/repositorio';
import { ESTADOS_OBRA } from '../comercial/tipos';
import { Icono, type NombreIcono } from '../components/Icono';
import { useEmpresas } from '../empresas/EmpresasContext';
import {
  clasificadas,
  resumenVisitas,
  type PeriodoVisitas,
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
import { leerVisitas, type Visita } from '../ruta/visitas';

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
      <Visitas empresas={empresas} constructoras={constructoras} obras={obras} />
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

const PERIODOS: Array<[PeriodoVisitas, string]> = [
  ['semana', 'Esta semana'],
  ['mes', 'Este mes'],
  ['trimestre', 'Últimos 3 meses'],
  ['todo', 'Todo'],
];
const TIPOS_VISITA: Array<[Visita['tipo'] | 'todo', string]> = [
  ['todo', 'Todas'],
  ['obra', 'Obras'],
  ['constructora', 'Constructoras'],
  ['instaladora', 'Instaladoras'],
];
const RUTA_FICHA = { obra: '/obras', constructora: '/constructoras', instaladora: '/instaladoras' } as const;
const fechaCorta = (f: string, conDia = false) =>
  new Date(f).toLocaleDateString('es-ES', { ...(conDia ? { weekday: 'long' } : {}), day: 'numeric', month: 'short', ...(f.slice(0, 4) !== String(new Date().getFullYear()) ? { year: 'numeric' } : {}) });
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Visitas hechas con la ruta del día: cuántas, a quién y qué días. */
function Visitas({ empresas, constructoras, obras }: DatosEstadisticas) {
  const [visitas, setVisitas] = useState<Visita[] | null>(null);
  const [error, setError] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoVisitas>('mes');
  const [tipo, setTipo] = useState<Visita['tipo'] | 'todo'>('todo');
  const [vista, setVista] = useState<'empresa' | 'dia'>('empresa');
  const ahora = useMemo(() => new Date(), []);

  useEffect(() => {
    let vivo = true;
    leerVisitas()
      .then((v) => vivo && setVisitas(v))
      .catch(() => vivo && setError('No se han podido leer las visitas.'));
    return () => {
      vivo = false;
    };
  }, []);

  // Nombre y VIP actuales (si la ficha sigue existiendo); si no, el guardado en la visita.
  const actual = useMemo(() => {
    const m = new Map<string, { nombre: string; vip: boolean }>();
    for (const o of obras) m.set(`obra:${o.id}`, { nombre: o.nombre, vip: false });
    for (const c of constructoras) m.set(`constructora:${c.id}`, { nombre: c.nombre, vip: c.vip === true });
    for (const e of empresas) m.set(`instaladora:${e.id}`, { nombre: e.nombre, vip: e.vip === true });
    return m;
  }, [empresas, constructoras, obras]);
  const r = useMemo(() => (visitas ? resumenVisitas(visitas, periodo, ahora, tipo) : null), [visitas, periodo, ahora, tipo]);

  const enlace = (v: { tipo: Visita['tipo']; entidadId: string; nombre: string }) => {
    const a = actual.get(`${v.tipo}:${v.entidadId}`);
    return (
      <>
        {a ? (
          <Link className="con-icono" to={`${RUTA_FICHA[v.tipo]}/${encodeURIComponent(v.entidadId)}`}>
            <Icono nombre={v.tipo} tamano={16} /> {a.nombre}
          </Link>
        ) : (
          <span className="con-icono"><Icono nombre={v.tipo} tamano={16} /> {v.nombre} (eliminada)</span>
        )}
        {a?.vip && <MarcaVip />}
      </>
    );
  };

  return (
    <section className="bloque" aria-label="Visitas">
      <h2>Visitas</h2>
      <small className="ayuda">Se apuntan al marcar «Visitada» en la ruta del día (y se quitan si la vuelves a dejar «Pendiente»).</small>
      <div className="filtros" role="group" aria-label="Periodo">
        {PERIODOS.map(([p, t]) => (
          <button key={p} type="button" className={`filtro ${periodo === p ? 'filtro-activo' : ''}`} aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>
            {t}
          </button>
        ))}
      </div>
      <div className="filtros" role="group" aria-label="Tipo visitado">
        {TIPOS_VISITA.map(([t, texto]) => (
          <button key={t} type="button" className={`filtro ${tipo === t ? 'filtro-activo' : ''}`} aria-pressed={tipo === t} onClick={() => setTipo(t)}>
            {texto}
          </button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!r && !error && <p className="nota">Leyendo visitas…</p>}
      {r && r.total === 0 && <p className="nota">{visitas?.length ? 'Ninguna visita en este periodo.' : 'Todavía no hay visitas registradas.'}</p>}
      {r && r.total > 0 && (
        <>
          <div className="cifras-visitas">
            <div><strong>{r.total}</strong><small>{r.total === 1 ? 'visita' : 'visitas'}</small></div>
            <div><strong>{r.visitadas.length}</strong><small>{r.visitadas.length === 1 ? 'visitada' : 'distintas'}</small></div>
            <div><strong>{r.dias.length}</strong><small>{r.dias.length === 1 ? 'día de ruta' : 'días de ruta'}</small></div>
          </div>
          <p className="nota">
            {[plural(r.porTipo.obra, 'obra', 'obras'), plural(r.porTipo.constructora, 'constructora', 'constructoras'), plural(r.porTipo.instaladora, 'instaladora', 'instaladoras')].join(' · ')}
          </p>
          <div className="filtros" role="group" aria-label="Ver visitas">
            <button type="button" className={`filtro ${vista === 'empresa' ? 'filtro-activo' : ''}`} aria-pressed={vista === 'empresa'} onClick={() => setVista('empresa')}>
              Por empresa u obra
            </button>
            <button type="button" className={`filtro ${vista === 'dia' ? 'filtro-activo' : ''}`} aria-pressed={vista === 'dia'} onClick={() => setVista('dia')}>
              Por día
            </button>
          </div>
          {vista === 'empresa' ? (
            <ul className="lista-visitas" aria-label="Visitadas">
              {r.visitadas.map((v) => (
                <li key={`${v.tipo}:${v.entidadId}`}>
                  {enlace(v)}
                  <small>{[v.municipio, plural(v.veces, 'visita', 'visitas'), `última ${fechaCorta(v.ultima)}`].filter(Boolean).join(' · ')}</small>
                </li>
              ))}
            </ul>
          ) : (
            <div className="dias-visitas">
              {r.dias.map((d) => (
                <section key={d.dia} aria-label={`Visitas del ${d.dia}`}>
                  <h3>{fechaCorta(d.dia, true)} · {plural(d.visitas.length, 'visita', 'visitas')}</h3>
                  <ul className="lista-visitas">
                    {d.visitas.map((v) => (
                      <li key={v.id}>
                        {enlace(v)}
                        <small>{[v.fecha.slice(11, 16), v.municipio].filter(Boolean).join(' · ')}</small>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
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
