import type { Constructora, EstadoObra, Obra } from '../comercial/tipos';
import type { Visita } from '../ruta/visitas';
import { provinciaDeCp } from '../comercial/direccion';
import type { Empresa } from '../empresas/tipos';

/**
 * Cálculos de la pantalla «Estadísticas». Solo cuentan lo que ya está en la app: no inventan datos.
 */

export type CapaCalor = 'instaladora' | 'constructora' | 'obra';

/** Obras que siguen vivas (ni finalizadas ni descartadas). */
export const obraActiva = (o: Pick<Obra, 'estado'>) => o.estado !== 'FINALIZADA' && o.estado !== 'DESCARTADA';

export interface DatosEstadisticas {
  empresas: Empresa[];
  constructoras: Constructora[];
  obras: Obra[];
}

/**
 * Puntos [lat, lng] del mapa de calor. Las obras: solo las activas. «Solo VIP» deja fuera las obras
 * (no son clientes). También cuenta cuántas de las elegidas no tienen ubicación y por eso no salen.
 */
export function puntosCalor(d: DatosEstadisticas, capas: ReadonlySet<CapaCalor>, soloVip: boolean): { puntos: Array<[number, number]>; sinUbicacion: number } {
  const puntos: Array<[number, number]> = [];
  let sinUbicacion = 0;
  const poner = (lat: number | undefined, lng: number | undefined) => {
    if (typeof lat === 'number' && typeof lng === 'number') puntos.push([lat, lng]);
    else sinUbicacion++;
  };
  if (capas.has('instaladora')) for (const e of d.empresas) if (!soloVip || e.vip) poner(e.lat, e.lng);
  if (capas.has('constructora')) for (const c of d.constructoras) if (!soloVip || c.vip) poner(c.ubicacion?.lat, c.ubicacion?.lng);
  if (capas.has('obra') && !soloVip) for (const o of d.obras) if (obraActiva(o)) poner(o.ubicacion?.lat, o.ubicacion?.lng);
  return { puntos, sinUbicacion };
}

export interface Zona {
  nombre: string;
  total: number;
  porEstado: Partial<Record<EstadoObra, number>>;
  obras: Obra[];
}
export interface ZonaProvincia extends Zona {
  municipios: Zona[];
}

export const SIN_PROVINCIA = 'Sin provincia';
export const SIN_MUNICIPIO = 'Sin municipio';
const clave = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const porTotal = <T extends Zona>(a: T, b: T) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es');

/** Obras agrupadas por provincia y, dentro, por municipio (de más a menos obras). */
export function obrasPorZona(obras: Obra[], soloActivas: boolean): ZonaProvincia[] {
  const provincias = new Map<string, ZonaProvincia & { _mun: Map<string, Zona> }>();
  for (const o of obras) {
    if (soloActivas && !obraActiva(o)) continue;
    const prov = o.provincia ?? (o.cp ? provinciaDeCp(o.cp) : undefined) ?? SIN_PROVINCIA;
    let p = provincias.get(prov);
    if (!p) provincias.set(prov, (p = { nombre: prov, total: 0, porEstado: {}, obras: [], municipios: [], _mun: new Map() }));
    const mun = o.municipio?.trim() || SIN_MUNICIPIO;
    let m = p._mun.get(clave(mun));
    if (!m) p._mun.set(clave(mun), (m = { nombre: mun, total: 0, porEstado: {}, obras: [] }));
    for (const z of [p, m]) {
      z.total++;
      z.porEstado[o.estado] = (z.porEstado[o.estado] ?? 0) + 1;
      z.obras.push(o);
    }
  }
  return [...provincias.values()]
    .map(({ _mun, ...p }) => ({ ...p, municipios: [..._mun.values()].sort(porTotal) }))
    .sort((a, b) => (a.nombre === SIN_PROVINCIA ? 1 : b.nombre === SIN_PROVINCIA ? -1 : porTotal(a, b)));
}

const MES = 30 * 24 * 60 * 60 * 1000;
/** «Sin atender»: sin ninguna nota (null) o sin notas en los últimos N meses. */
export type CriterioAtencion = null | 3 | 6 | 12;

export interface Clasificada {
  empresa: Empresa & { rankingSector: number };
  /** Fecha (ms) de la última nota, si la hay. */
  ultimaNota?: number;
}

/** Provincias que tienen empresas con posición en el ranking. */
export function provinciasConRanking(empresas: Empresa[]): string[] {
  return [...new Set(empresas.filter((e) => typeof e.rankingSector === 'number').map((e) => e.provincia ?? SIN_PROVINCIA))].sort((a, b) =>
    a.localeCompare(b, 'es'),
  );
}

/**
 * Empresas con posición en el ranking de una provincia, de la mejor a la peor, separando
 * las que llevan tiempo sin atender (según la fecha de su última nota).
 */
export function clasificadas(
  empresas: Empresa[],
  provincia: string,
  ultimaNota: Map<string, number>,
  criterio: CriterioAtencion,
  ahora: Date,
): { sinAtender: Clasificada[]; atendidas: Clasificada[] } {
  const lista = empresas
    .filter((e): e is Clasificada['empresa'] => typeof e.rankingSector === 'number' && (e.provincia ?? SIN_PROVINCIA) === provincia)
    .sort((a, b) => a.rankingSector - b.rankingSector)
    .map((empresa) => ({ empresa, ultimaNota: ultimaNota.get(`instaladora:${empresa.id}`) }));
  const sinAtender = (c: Clasificada) =>
    c.ultimaNota === undefined || (criterio !== null && ahora.getTime() - c.ultimaNota >= criterio * MES);
  return { sinAtender: lista.filter(sinAtender), atendidas: lista.filter((c) => !sinAtender(c)) };
}

/** "hoy", "hace 5 días", "hace 4 meses". */
export function haceCuanto(ms: number, ahora: Date): string {
  const dias = Math.floor((ahora.getTime() - ms) / (24 * 60 * 60 * 1000));
  if (dias <= 0) return 'hoy';
  if (dias < 45) return dias === 1 ? 'hace 1 día' : `hace ${dias} días`;
  const meses = Math.floor(dias / 30);
  return `hace ${meses} meses`;
}

// ---------- Visitas (al marcar «Visitada» en la ruta) ----------

export type PeriodoVisitas = 'semana' | 'mes' | 'trimestre' | 'todo';
const dosCifras = (n: number) => String(n).padStart(2, '0');
const diaLocal = (d: Date) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

/** Primer día (AAAA-MM-DD) que cuenta en el periodo: semana desde el lunes, mes desde el día 1. */
export function inicioPeriodo(p: PeriodoVisitas, ahora: Date): string | null {
  if (p === 'todo') return null;
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  if (p === 'semana') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  else if (p === 'mes') d.setDate(1);
  else d.setDate(d.getDate() - 90);
  return diaLocal(d);
}

export interface VisitadaResumen {
  tipo: Visita['tipo'];
  entidadId: string;
  nombre: string;
  municipio?: string;
  veces: number;
  /** "AAAA-MM-DDTHH:MM" de la última visita. */
  ultima: string;
}

/** Visitas del periodo: por tipo, por empresa/obra (más visitadas primero) y por día (más reciente primero). */
export function resumenVisitas(visitas: Visita[], periodo: PeriodoVisitas, ahora: Date, tipo: Visita['tipo'] | 'todo' = 'todo') {
  const desde = inicioPeriodo(periodo, ahora);
  const lista = visitas
    .filter((v) => (!desde || v.fecha.slice(0, 10) >= desde) && (tipo === 'todo' || v.tipo === tipo))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const porTipo = { obra: 0, constructora: 0, instaladora: 0 };
  const visitadas = new Map<string, VisitadaResumen>();
  const dias = new Map<string, Visita[]>();
  for (const v of lista) {
    porTipo[v.tipo]++;
    const k = `${v.tipo}:${v.entidadId}`;
    const r = visitadas.get(k);
    if (r) r.veces++;
    else visitadas.set(k, { tipo: v.tipo, entidadId: v.entidadId, nombre: v.nombre, municipio: v.municipio, veces: 1, ultima: v.fecha });
    const dia = v.fecha.slice(0, 10);
    dias.set(dia, [...(dias.get(dia) ?? []), v]);
  }
  return {
    total: lista.length,
    porTipo,
    visitadas: [...visitadas.values()].sort((a, b) => b.veces - a.veces || b.ultima.localeCompare(a.ultima)),
    dias: [...dias.entries()].map(([dia, vs]) => ({ dia, visitas: [...vs].sort((a, b) => a.fecha.localeCompare(b.fecha)) })),
  };
}
