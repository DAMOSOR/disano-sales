import { distanciaKm } from '../empresas/distancia';
import { formatoLocal } from '../comercial/recordatorios';
import type { Obra, Recordatorio } from '../comercial/tipos';
import { claveParada, ordenarPorCercania, type Parada } from './ruta';

/** Por qué se sugiere una parada. */
export interface Motivo {
  tipo: 'toca' | 'pronto' | 'sin-notas' | 'vinculada';
  texto: string;
}
export interface ParadaSugerida extends Parada {
  motivos: Motivo[];
}
export interface Prioridades {
  recordatorios: boolean;
  sinNotas: boolean;
  vinculadas: boolean;
}
/** Qué se visita: de todo un poco, o solo un tipo. «con obra» = vinculadas a alguna obra dada de alta. */
export type TipoRuta = 'todo' | 'obras' | 'instaladoras' | 'instaladoras-obra' | 'constructoras' | 'constructoras-obra';

export interface DatosSugerencia {
  /** Obras, constructoras e instaladoras con coordenadas. */
  candidatas: Parada[];
  obras: Array<Pick<Obra, 'id' | 'nombre' | 'constructoraIds' | 'instaladoraIds'> & Partial<Pick<Obra, 'estado'>>>;
  recordatorios: Recordatorio[];
  /** Fecha (ms) de la última nota, por clave "tipo:id". */
  ultimaNota: Map<string, number>;
}
export interface OpcionesSugerencia {
  salida: { lat: number; lng: number };
  /** null = toda la zona. */
  radioKm: number | null;
  paradas: number;
  /** Sin indicar = 'todo'. */
  tipo?: TipoRuta;
  /** Solo clientes VIP (instaladoras y constructoras marcadas como VIP; las obras no entran). */
  soloVip?: boolean;
  prioridades: Prioridades;
  ahora: Date;
  /** Claves "tipo:id" que no se deben proponer (descartadas o ya sugeridas). */
  excluir?: Set<string>;
}

const DIA = 24 * 60 * 60 * 1000;
const MES = 30 * DIA;
/** Una empresa de la obra se lleva a la ruta si está a menos de esto de la obra. */
export const RADIO_VINCULADA_KM = 10;

/** Obras a las que está vinculada cada empresa, por clave "tipo:id". Cuentan aunque la obra no tenga ubicación. */
function obrasPorEmpresa(obras: DatosSugerencia['obras']): Map<string, string[]> {
  const mapa = new Map<string, string[]>();
  for (const o of obras) {
    for (const k of [...(o.constructoraIds ?? []).map((id) => `constructora:${id}`), ...(o.instaladoraIds ?? []).map((id) => `instaladora:${id}`)]) {
      mapa.set(k, [...(mapa.get(k) ?? []), o.nombre]);
    }
  }
  return mapa;
}

/** "mañana 10:00" / "vie 12 dic, 09:00" */
function cuando(fecha: string, ahora: Date): string {
  const d = new Date(fecha);
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const manana = new Date(ahora.getTime() + DIA);
  if (d.toDateString() === ahora.toDateString()) return `hoy ${hora}`;
  if (d.toDateString() === manana.toDateString()) return `mañana ${hora}`;
  return d.toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/**
 * Propone una ruta: obras y empresas cerca del punto de salida, dando prioridad a
 * recordatorios pendientes, a las que llevan tiempo sin notas y llevando juntas
 * una obra y sus empresas. Luego las ordena por cercanía.
 * Solo usa datos que ya están en la app: no inventa nada.
 */
export function sugerirRuta(datos: DatosSugerencia, op: OpcionesSugerencia): ParadaSugerida[] {
  const { salida, prioridades } = op;
  const radio = op.radioKm ?? Infinity;
  const ahora = formatoLocal(op.ahora);
  const pronto = formatoLocal(new Date(op.ahora.getTime() + 2 * DIA));
  const tipo = op.tipo ?? 'todo';
  const conObra = tipo.endsWith('-obra');
  // Las obras finalizadas o descartadas no se proponen ni cuentan como obra de una empresa.
  const cerrada = (o: { estado?: string }) => o.estado === 'FINALIZADA' || o.estado === 'DESCARTADA';
  const obras = datos.obras.filter((o) => !cerrada(o));
  const cerradas = new Set(datos.obras.filter(cerrada).map((o) => `obra:${o.id}`));
  const obrasDe = obrasPorEmpresa(obras);
  const candidatas = datos.candidatas.filter(
    (c) => !cerradas.has(claveParada(c)) && (!op.soloVip || c.vip === true) && (tipo === 'todo' || (tipo.startsWith(c.tipo) && (!conObra || obrasDe.has(claveParada(c))))),
  );
  const porClave = new Map(candidatas.map((c) => [claveParada(c), c]));

  // Vínculos obra ↔ constructora/instaladora (solo los que tienen ubicación).
  const vinculos = new Map<string, Array<{ clave: string; texto: string }>>();
  const enlazar = (a: string, b: string, texto: string) => {
    if (!porClave.has(a) || !porClave.has(b)) return;
    vinculos.set(a, [...(vinculos.get(a) ?? []), { clave: b, texto }]);
  };
  for (const o of obras) {
    const obra = `obra:${o.id}`;
    for (const [tipo, ids] of [
      ['constructora', o.constructoraIds],
      ['instaladora', o.instaladoraIds],
    ] as const) {
      for (const id of ids ?? []) {
        const empresa = `${tipo}:${id}`;
        enlazar(obra, empresa, `${tipo === 'constructora' ? 'Construye' : 'Trabaja en'} «${o.nombre}»`);
        enlazar(empresa, obra, `Obra de «${porClave.get(empresa)?.nombre ?? ''}»`);
      }
    }
  }

  // Recordatorio pendiente más próximo de cada obra o empresa.
  const recordatorio = new Map<string, Recordatorio>();
  for (const r of datos.recordatorios) {
    if (r.hecho) continue;
    const k = `${r.entidadTipo}:${r.entidadId}`;
    const previo = recordatorio.get(k);
    if (!previo || r.fecha < previo.fecha) recordatorio.set(k, r);
  }

  const cerca = (a: Parada, b: { lat: number; lng: number }) => distanciaKm(a.lat, a.lng, b.lat, b.lng);
  const puntuadas = candidatas
    .filter((c) => !op.excluir?.has(claveParada(c)))
    .map((c) => ({ c, km: cerca(c, salida) }))
    .filter(({ km }) => km <= radio)
    .map(({ c, km }) => {
      const clave = claveParada(c);
      const motivos: Motivo[] = [];
      // Más cerca, algo más de puntos (desempata).
      let puntos = 10 / (1 + km / 10);
      if (prioridades.recordatorios) {
        const r = recordatorio.get(clave);
        if (r && r.fecha <= ahora) {
          puntos += 50;
          motivos.push({ tipo: 'toca', texto: 'Recordatorio: ya toca' });
        } else if (r && r.fecha <= pronto) {
          puntos += 30;
          motivos.push({ tipo: 'pronto', texto: `Recordatorio ${cuando(r.fecha, op.ahora)}` });
        }
      }
      if (prioridades.sinNotas) {
        const ultima = datos.ultimaNota.get(clave);
        if (ultima === undefined) {
          puntos += 15;
          motivos.push({ tipo: 'sin-notas', texto: 'Sin notas todavía' });
        } else {
          const meses = Math.floor((op.ahora.getTime() - ultima) / MES);
          if (meses >= 3) {
            puntos += 10 + Math.min(meses, 12) * 2;
            motivos.push({ tipo: 'sin-notas', texto: `Última nota hace ${meses} meses` });
          }
        }
      }
      if (conObra) {
        const [primera, ...otras] = obrasDe.get(clave) ?? [];
        const texto = `${c.tipo === 'constructora' ? 'Construye' : 'Trabaja en'} «${primera}»`;
        motivos.push({ tipo: 'vinculada', texto: otras.length ? `${texto} y ${otras.length} más` : texto });
      }
      if (prioridades.vinculadas) {
        // Una obra con sus empresas cerca vale más: se visitan de una vez.
        const juntas = (vinculos.get(clave) ?? []).filter((v) => cerca(c, porClave.get(v.clave)!) <= RADIO_VINCULADA_KM).length;
        puntos += Math.min(juntas, 3) * 5;
      }
      return { ...c, motivos, puntos };
    })
    .sort((a, b) => b.puntos - a.puntos);

  const disponibles = new Map(puntuadas.map((p) => [claveParada(p), p]));
  const elegidas: ParadaSugerida[] = [];
  const usadas = new Set<string>();
  const anadir = (p: ParadaSugerida) => {
    usadas.add(claveParada(p));
    elegidas.push(p);
  };
  for (const p of puntuadas) {
    if (elegidas.length >= op.paradas) break;
    const clave = claveParada(p);
    if (usadas.has(clave)) continue;
    const { puntos: _puntos, ...parada } = p;
    void _puntos;
    anadir(parada);
    if (!prioridades.vinculadas) continue;
    for (const v of vinculos.get(clave) ?? []) {
      if (elegidas.length >= op.paradas) break;
      const otra = disponibles.get(v.clave);
      if (!otra || usadas.has(v.clave) || cerca(p, otra) > RADIO_VINCULADA_KM) continue;
      const { puntos: _p, ...resto } = otra;
      void _p;
      anadir({ ...resto, motivos: [...resto.motivos, { tipo: 'vinculada', texto: v.texto }] });
    }
  }
  return ordenarPorCercania(elegidas, salida) as ParadaSugerida[];
}

/** Centro aproximado de un municipio, a partir de lo que hay en el mapa en él. */
export function centroMunicipio(candidatas: Parada[], municipio: string): { lat: number; lng: number } | null {
  const norma = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const en = candidatas.filter((c) => c.municipio && norma(c.municipio) === norma(municipio));
  if (!en.length) return null;
  return { lat: en.reduce((s, c) => s + c.lat, 0) / en.length, lng: en.reduce((s, c) => s + c.lng, 0) / en.length };
}
