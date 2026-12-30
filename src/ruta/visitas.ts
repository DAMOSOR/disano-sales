import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { COLECCIONES } from '../firebase/colecciones';
import { rutaColeccion } from '../espacio/espacio';
import { formatoLocal } from '../comercial/recordatorios';
import type { Parada } from './ruta';

/**
 * Registro de visitas (colección "visitas"): se crea una al marcar una parada de la ruta como
 * «Visitada» y se quita si se vuelve a dejar pendiente. Sirve para las estadísticas.
 */
export interface Visita {
  id: string;
  tipo: Parada['tipo'];
  entidadId: string;
  /** Nombre en el momento de la visita (por si luego se elimina la ficha). */
  nombre: string;
  municipio?: string;
  /** Día y hora locales: "AAAA-MM-DDTHH:MM". */
  fecha: string;
}

function base() {
  if (!db) throw new Error('Firebase no está configurado');
  return db;
}

/**
 * Guarda la visita y devuelve su id al momento. Sin conexión, queda en la cola de Firestore
 * y se envía al recuperarla; la promesa solo falla si el servidor la rechaza.
 */
export function registrarVisita(p: Parada, ahora: Date): { id: string; guardada: Promise<void> } {
  const ref = doc(collection(base(), rutaColeccion(COLECCIONES.visitas)));
  const guardada = setDoc(ref, {
    tipo: p.tipo,
    entidadId: p.id,
    nombre: p.nombre,
    ...(p.municipio ? { municipio: p.municipio } : {}),
    fecha: formatoLocal(ahora),
    creadoEn: serverTimestamp(),
  });
  return { id: ref.id, guardada };
}

/** Quita una visita recién marcada (al pulsar «Pendiente» en la ruta). */
export async function anularVisita(id: string): Promise<void> {
  await deleteDoc(doc(base(), rutaColeccion(COLECCIONES.visitas), id));
}

/** Todas las visitas (solo lectura), de la más reciente a la más antigua. */
export async function leerVisitas(): Promise<Visita[]> {
  const snap = await getDocs(collection(base(), rutaColeccion(COLECCIONES.visitas)));
  const lista: Visita[] = [];
  snap.forEach((d) => {
    const x = d.data();
    if ((x.tipo === 'obra' || x.tipo === 'constructora' || x.tipo === 'instaladora') && typeof x.entidadId === 'string' && typeof x.fecha === 'string') {
      lista.push({ id: d.id, tipo: x.tipo, entidadId: x.entidadId, nombre: typeof x.nombre === 'string' ? x.nombre : '(sin nombre)', municipio: x.municipio, fecha: x.fecha });
    }
  });
  return lista.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
