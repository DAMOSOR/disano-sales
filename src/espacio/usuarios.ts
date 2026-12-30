import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';
import type { Espacio } from './espacio';
import { esZona } from './zonas';

/** Ficha de cada compañero: usuarios/{uid} = { nombre, zona, activo }. Solo la escribe el administrador. */
function aEspacio(uid: string, d: Record<string, unknown> | undefined): Espacio | null {
  if (!d || d.activo !== true || !esZona(d.zona)) return null;
  return { uid, nombre: typeof d.nombre === 'string' && d.nombre.trim() ? d.nombre : 'Compañero', zona: d.zona };
}

/** Espacio del compañero que ha entrado; null si su cuenta no está dada de alta o está desactivada. */
export async function leerMiEspacio(uid: string): Promise<Espacio | null> {
  if (!db) throw new Error('Firebase no está configurado');
  try {
    return aEspacio(uid, (await getDoc(doc(db, 'usuarios', uid))).data());
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return null;
    throw e;
  }
}

/** Compañeros dados de alta (solo puede leerlo el administrador). */
export async function leerCompaneros(): Promise<Espacio[]> {
  if (!db) return [];
  const snap = await getDocs(collection(db, 'usuarios'));
  return snap.docs.map((d) => aEspacio(d.id, d.data())).filter((e): e is Espacio => e !== null);
}
