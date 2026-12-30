import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useComercial } from '../comercial/ComercialContext';
import { fechasUltimaNota } from '../comercial/repositorio';
import { distanciaKm, formatearDistancia } from '../empresas/distancia';
import { claveLocal } from '../espacio/espacio';
import { obtenerPosicion } from '../mapa/geolocalizacion';
import { useEmpresasDeObra } from './empresasDeObra';
import { claveParada, kmTotales, useRuta, type Parada } from './ruta';
import { centroMunicipio, sugerirRuta, type ParadaSugerida, type Prioridades, type TipoRuta } from './sugerencia';
import { Icono, type NombreIcono } from '../components/Icono';
import { CoronaNumero, MarcaVip } from './MarcaVip';

const RUTA = { obra: '/obras', constructora: '/constructoras', instaladora: '/instaladoras' } as const;
const RADIOS: Array<[number | null, string]> = [
  [10, '10 km'],
  [25, '25 km'],
  [50, '50 km'],
  [100, '100 km'],
  [150, '150 km'],
  [200, '200 km'],
  [250, '250 km'],
  [null, 'Toda la zona'],
];
const TIPOS: Array<[TipoRuta, NombreIcono, string, string]> = [
  ['todo', 'mezcla', 'De todo', 'obras ni empresas'],
  ['obras', 'obra', 'Obras', 'obras'],
  ['instaladoras', 'instaladora', 'Instaladoras', 'instaladoras'],
  ['instaladoras-obra', 'instaladora', 'Instaladoras con obra', 'instaladoras con obra'],
  ['constructoras', 'constructora', 'Constructoras', 'constructoras'],
  ['constructoras-obra', 'constructora', 'Constructoras con obra', 'constructoras con obra'],
];
/** Con «Solo VIP» no hay obras: se elige entre instaladoras, constructoras o ambas. */
const TIPOS_VIP: Array<[TipoRuta, NombreIcono, string]> = [
  ['todo', 'mezcla', 'Ambas'],
  ['instaladoras', 'instaladora', 'Instaladoras'],
  ['constructoras', 'constructora', 'Constructoras'],
];
const PRIORIDADES: Array<[keyof Prioridades, NombreIcono, string]> = [
  ['recordatorios', 'recordatorio', 'Recordatorios'],
  ['sinNotas', 'reloj', 'Sin notas hace tiempo'],
  ['vinculadas', 'enlace', 'Empresas de la obra'],
];
const ICONO_MOTIVO: Record<ParadaSugerida['motivos'][number]['tipo'], NombreIcono> = {
  toca: 'recordatorio',
  pronto: 'recordatorio',
  'sin-notas': 'reloj',
  vinculada: 'enlace',
};
/**
 * La sugerencia se recuerda mientras la app siga abierta (sessionStorage): al entrar en una ficha
 * y volver atrás, la lista sigue ahí y en el mismo punto de la pantalla.
 */
const CLAVE_SUGERENCIA = 'disano-ruta-sugerida';
interface Recordada {
  abierto: boolean;
  tipo: TipoRuta;
  soloVip: boolean;
  desde: 'gps' | 'municipio';
  municipio: string;
  radio: number | null;
  cuantas: number;
  prioridades: Prioridades;
  sugeridas: ParadaSugerida[] | null;
  salida: { lat: number; lng: number } | null;
  excluir: string[];
  scroll?: number;
}
function leerRecordada(): Partial<Recordada> {
  try {
    return JSON.parse(sessionStorage.getItem(claveLocal(CLAVE_SUGERENCIA)) ?? '{}') as Partial<Recordada>;
  } catch {
    return {};
  }
}
function guardarRecordada(r: Recordada) {
  try {
    sessionStorage.setItem(claveLocal(CLAVE_SUGERENCIA), JSON.stringify(r));
  } catch {
    /* sin almacenamiento: simplemente no se recuerda */
  }
}
/** Parte de la pantalla que hace scroll (el contenido bajo la cabecera). */
const zonaScroll = () => document.querySelector<HTMLElement>('.contenido');

const sinMotivos = ({ motivos: _m, ...p }: ParadaSugerida): Parada => (void _m, p);

/** «Sugerir ruta»: propone paradas según tus obras, sus empresas y tus recordatorios. */
export function SugerirRuta({ candidatas }: { candidatas: Parada[] }) {
  const { obras, recordatorios } = useComercial();
  const empresasDeObra = useEmpresasDeObra();
  const { paradas, cambiar } = useRuta();
  const [recordada] = useState(leerRecordada);
  const [abierto, setAbierto] = useState(recordada.abierto ?? false);
  const [tipo, setTipo] = useState<TipoRuta>(recordada.tipo ?? 'todo');
  const [soloVip, setSoloVip] = useState(recordada.soloVip ?? false);
  const [desde, setDesde] = useState<'gps' | 'municipio'>(recordada.desde ?? 'gps');
  const [municipio, setMunicipio] = useState(recordada.municipio ?? '');
  const [radio, setRadio] = useState<number | null>(recordada.radio === undefined ? 25 : recordada.radio);
  const [cuantas, setCuantas] = useState(recordada.cuantas ?? 6);
  const [prioridades, setPrioridades] = useState<Prioridades>(recordada.prioridades ?? { recordatorios: true, sinNotas: true, vinculadas: true });
  const [sugeridas, setSugeridas] = useState<ParadaSugerida[] | null>(recordada.sugeridas ?? null);
  const [salida, setSalida] = useState<{ lat: number; lng: number } | null>(recordada.salida ?? null);
  const [excluir, setExcluir] = useState<Set<string>>(new Set(recordada.excluir ?? []));

  useEffect(() => {
    guardarRecordada({ abierto, tipo, soloVip, desde, municipio, radio, cuantas, prioridades, sugeridas, salida, excluir: [...excluir] });
  }, [abierto, tipo, soloVip, desde, municipio, radio, cuantas, prioridades, sugeridas, salida, excluir]);

  // Al volver de una ficha: deja la pantalla donde estaba.
  useEffect(() => {
    if (recordada.scroll && recordada.sugeridas) {
      const y = recordada.scroll;
      requestAnimationFrame(() => zonaScroll()?.scrollTo({ top: y }));
    }
  }, [recordada]);
  const recordarScroll = () => {
    guardarRecordada({ abierto, tipo, soloVip, desde, municipio, radio, cuantas, prioridades, sugeridas, salida, excluir: [...excluir], scroll: zonaScroll()?.scrollTop ?? 0 });
  };
  const [ultimaNota, setUltimaNota] = useState<Map<string, number> | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [confirmar, setConfirmar] = useState(false);

  const municipios = useMemo(
    () => [...new Set(candidatas.map((c) => c.municipio?.trim()).filter((m): m is string => !!m))].sort((a, b) => a.localeCompare(b, 'es')),
    [candidatas],
  );

  const calcular = async (otra: boolean) => {
    setAviso('');
    setConfirmar(false);
    setCalculando(true);
    try {
      let punto = otra ? salida : null;
      if (!punto) {
        if (desde === 'gps') {
          try {
            punto = await obtenerPosicion();
          } catch (e) {
            setAviso(`${e instanceof Error ? e.message : 'No se ha podido obtener tu ubicación.'} Elige un municipio de salida.`);
            return;
          }
        } else {
          if (!municipio) {
            setAviso('Elige el municipio de salida.');
            return;
          }
          punto = centroMunicipio(candidatas, municipio);
          if (!punto) {
            setAviso(`No hay nada con ubicación en ${municipio}.`);
            return;
          }
        }
      }
      // Las notas se leen una vez (solo lectura) para saber a quién llevas tiempo sin atender.
      let notas = ultimaNota;
      let prio = prioridades;
      if (prio.sinNotas && !notas) {
        try {
          notas = await fechasUltimaNota();
          setUltimaNota(notas);
        } catch {
          setAviso('No se han podido leer las notas: la sugerencia no tiene en cuenta cuándo fue la última.');
          prio = { ...prio, sinNotas: false };
        }
      }
      const fuera = otra ? new Set([...excluir, ...(sugeridas ?? []).map(claveParada)]) : new Set<string>();
      const lista = sugerirRuta(
        { candidatas, obras, recordatorios, ultimaNota: notas ?? new Map() },
        { salida: punto, radioKm: radio, paradas: cuantas, tipo, soloVip, prioridades: prio, ahora: new Date(), excluir: fuera },
      );
      if (lista.length === 0) {
        const que = soloVip ? `clientes VIP${tipo === 'instaladoras' ? ' instaladoras' : tipo === 'constructoras' ? ' constructoras' : ''}` : TIPOS.find(([t]) => t === tipo)![3];
        setAviso(otra ? 'No quedan más sugerencias en ese radio.' : `No hay ${que} con ubicación en ese radio. Prueba con uno mayor.`);
        if (!otra) setSugeridas(null);
        return;
      }
      setSalida(punto);
      setExcluir(fuera);
      setSugeridas(lista);
    } finally {
      setCalculando(false);
    }
  };

  // Al cambiar de tipo, la lista anterior ya no corresponde.
  const elegirTipo = (t: TipoRuta) => {
    setTipo(t);
    setSugeridas(null);
    setConfirmar(false);
    setAviso('');
  };
  // «Solo VIP»: las obras no son clientes, así que el tipo pasa a instaladoras, constructoras o ambas.
  const elegirVip = (v: boolean) => {
    setSoloVip(v);
    if (v && !TIPOS_VIP.some(([t]) => t === tipo)) setTipo('todo');
    setSugeridas(null);
    setConfirmar(false);
    setAviso('');
  };
  const terminar = () => {
    setSugeridas(null);
    setExcluir(new Set());
    setConfirmar(false);
    setAbierto(false);
  };
  const usar = () => {
    if (!sugeridas) return;
    if (paradas.length > 0 && !confirmar) {
      setConfirmar(true);
      return;
    }
    cambiar(sugeridas.map(sinMotivos));
    terminar();
  };
  const anadirALaMia = () => {
    if (!sugeridas) return;
    const ya = new Set(paradas.map(claveParada));
    cambiar([...paradas, ...sugeridas.filter((p) => !ya.has(claveParada(p))).map(sinMotivos)]);
    terminar();
  };
  const descartar = (p: ParadaSugerida) => {
    setExcluir((x) => new Set([...x, claveParada(p)]));
    setSugeridas((xs) => (xs ?? []).filter((y) => claveParada(y) !== claveParada(p)));
  };

  if (!abierto) {
    return (
      <button type="button" className="boton boton-sugerir" onClick={() => setAbierto(true)}>
        <Icono nombre="sugerir" /> Sugerir ruta
      </button>
    );
  }

  return (
    <section className="bloque sugerir" aria-label="Ruta sugerida">
      <div className="sugerir-cabecera">
        <h2 className="con-icono"><Icono nombre="sugerir" cuadro /> Ruta sugerida</h2>
        <button type="button" className="ficha-cerrar" aria-label="Cerrar sugerencia" onClick={terminar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <small className="ayuda">Según tus obras, sus empresas y tus recordatorios. Solo entra lo que tiene ubicación en el mapa.</small>

      <div className="filtros" role="group" aria-label="Clientes">
        <button type="button" disabled={calculando} className={`filtro ${!soloVip ? 'filtro-activo' : ''}`} aria-pressed={!soloVip} onClick={() => elegirVip(false)}>
          Todos
        </button>
        <button type="button" disabled={calculando} className={`filtro ${soloVip ? 'filtro-activo' : ''}`} aria-pressed={soloVip} onClick={() => elegirVip(true)}>
          <Icono nombre="vip" /> Solo VIP
        </button>
      </div>
      <div className="sugerir-tipos" role="group" aria-label="Tipo de ruta">
        {(soloVip ? TIPOS_VIP : TIPOS).map(([t, icono, texto]) => (
          <button key={t} type="button" disabled={calculando} className={`filtro ${tipo === t ? 'filtro-activo' : ''}`} aria-pressed={tipo === t} onClick={() => elegirTipo(t)}>
            <Icono nombre={icono} /> {texto}
          </button>
        ))}
      </div>

      <div className="filtros" role="group" aria-label="Salir desde">
        <button type="button" className={`filtro ${desde === 'gps' ? 'filtro-activo' : ''}`} aria-pressed={desde === 'gps'} onClick={() => setDesde('gps')}>
          <Icono nombre="gps" /> Donde estoy
        </button>
        <button type="button" className={`filtro ${desde === 'municipio' ? 'filtro-activo' : ''}`} aria-pressed={desde === 'municipio'} onClick={() => setDesde('municipio')}>
          Un municipio
        </button>
      </div>
      {desde === 'municipio' && (
        <label className="campo">
          Municipio de salida
          <select value={municipio} onChange={(e) => setMunicipio(e.target.value)}>
            <option value="">Elige…</option>
            {municipios.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      )}
      <div className="sugerir-fila">
        <label className="campo">
          Radio
          <select value={radio ?? ''} onChange={(e) => setRadio(e.target.value ? Number(e.target.value) : null)}>
            {RADIOS.map(([v, t]) => (
              <option key={t} value={v ?? ''}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Paradas
          <select value={cuantas} onChange={(e) => setCuantas(Number(e.target.value))}>
            {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="filtros" role="group" aria-label="Dar prioridad a">
        {PRIORIDADES.filter(([k]) => k !== 'vinculadas' || (tipo === 'todo' && !soloVip)).map(([k, icono, t]) => (
          <button key={k} type="button" className={`filtro ${prioridades[k] ? 'filtro-activo' : ''}`} aria-pressed={prioridades[k]} onClick={() => setPrioridades((p) => ({ ...p, [k]: !p[k] }))}>
            <Icono nombre={icono} /> {t}
          </button>
        ))}
      </div>
      <button type="button" className="boton" disabled={calculando} onClick={() => void calcular(false)}>
        {calculando ? 'Buscando…' : sugeridas ? 'Volver a sugerir' : 'Sugerir ruta'}
      </button>
      {aviso && (
        <p className="error" role="alert">
          {aviso}
        </p>
      )}

      {sugeridas && (
        <>
          <p className="nota">
            {sugeridas.length} {sugeridas.length === 1 ? 'parada' : 'paradas'} · unos {formatearDistancia(kmTotales(sugeridas, salida))} en línea recta
          </p>
          <ol className="lista-ruta" aria-label="Paradas sugeridas">
            {sugeridas.map((p, i) => {
              const anterior = i > 0 ? sugeridas[i - 1] : salida;
              const susEmpresas = p.tipo === 'obra' ? empresasDeObra(p.id) : [];
              // En una obra ya se ven todas sus empresas: no se repite «Obra de …».
              const motivos = susEmpresas.length ? p.motivos.filter((m) => m.tipo !== 'vinculada') : p.motivos;
              return (
                <li key={claveParada(p)} className={`parada ${p.vip ? 'parada-vip' : ''}`} aria-label={`Sugerida ${i + 1}: ${p.nombre}${p.vip ? ' (VIP)' : ''}`}>
                  <div className="parada-cabecera">
                    <span className="parada-numero">{i + 1}{p.vip && <CoronaNumero />}</span>
                    <div className="parada-datos">
                      <Link className="con-icono" to={`${RUTA[p.tipo]}/${encodeURIComponent(p.id)}`} onClick={recordarScroll}>
                        <Icono nombre={p.tipo} cuadro /> {p.nombre}
                      </Link>
                      {p.vip && <MarcaVip />}
                      <small>
                        {[p.municipio, anterior && `${formatearDistancia(distanciaKm(anterior.lat, anterior.lng, p.lat, p.lng))} desde ${i > 0 ? 'la anterior' : 'la salida'}`].filter(Boolean).join(' · ')}
                      </small>
                      {motivos.length + susEmpresas.length > 0 && (
                        <div className="motivos">
                          {motivos.map((m) => (
                            <span key={m.texto} className={`motivo motivo-${m.tipo}`}>
                              <Icono nombre={ICONO_MOTIVO[m.tipo]} tamano={14} /> {m.texto}
                            </span>
                          ))}
                          {susEmpresas.map((e) => (
                            <span key={e.nombre} className={`motivo motivo-vinculada ${e.vip ? 'motivo-vip' : ''}`}>
                              <Icono nombre={e.vip ? 'vip' : e.tipo} tamano={14} /> {e.nombre}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button type="button" className="parada-descartar" aria-label={`Descartar ${p.nombre}`} onClick={() => descartar(p)}>
                      <Icono nombre="cerrar" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
          {confirmar ? (
            <div className="botones-fila">
              <p>Tu ruta tiene {paradas.length} {paradas.length === 1 ? 'parada' : 'paradas'}. ¿Sustituirla por la sugerida?</p>
              <button type="button" className="boton" onClick={usar}>
                Sí, sustituir
              </button>
              <button type="button" className="boton-secundario-claro" onClick={() => setConfirmar(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <div className="botones-fila">
              <button type="button" className="boton" onClick={usar}>
                <Icono nombre="ruta" /> Usar esta ruta
              </button>
              {paradas.length > 0 && (
                <button type="button" className="boton-secundario-claro" onClick={anadirALaMia}>
                  + Añadir a la mía
                </button>
              )}
              <button type="button" className="boton-secundario-claro" disabled={calculando} onClick={() => void calcular(true)}>
                <Icono nombre="otra" /> Otra sugerencia
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
