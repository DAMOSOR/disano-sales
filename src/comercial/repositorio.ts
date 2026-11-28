import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { COLECCIONES } from '../firebase/colecciones';
import { limpiar } from './validacion';
import type { Constructora, Contacto, Nota, Obra, Oportunidad, Relacion, TipoEntidad } from './tipos';

/**
 * Acceso a Firestore del módulo comercial.
 * - Solo crea y actualiza: NO hay funciones de borrado de documentos.
 * - Al actualizar, los campos vacíos se eliminan del documento (no se guardan cadenas vacías).
 */

type ColeccionComercial = 'constructoras' | 'relaciones' | 'obras' | 'oportunidades' | 'contactos';

function base(): Firestore {
  if (!db) throw new Error('Firebase no está configurado');
  return db;
}

/** Campos editables de cada colección (para saber qué borrar si se vacían). */
const CAMPOS: Record<ColeccionComercial, string[]> = {
  constructoras: ['nombre', 'cif', 'direccion', 'cp', 'municipio', 'provincia', 'telefono', 'email', 'web', 'contacto', 'fuente', 'observaciones', 'estadoVerificacion', 'ubicacion'],
  relaciones: ['constructoraId', 'instaladoraId', 'obraId', 'tipo', 'fuente', 'fechaComprobacion', 'observaciones', 'estado'],
  obras: ['nombre', 'municipio', 'provincia', 'direccion', 'constructoraIds', 'instaladoraIds', 'jefeObraIds', 'promotor', 'importe', 'fechaAdjudicacion', 'estado', 'fuente', 'enlaceExpediente', 'observaciones'],
  oportunidades: ['obraId', 'constructoraId', 'instaladoraId', 'contacto', 'potencial', 'importeEstimado', 'estado', 'proximaAccion', 'fechaProximaAccion', 'observaciones'],
  contactos: ['nombre', 'rol', 'cargo', 'telefonos', 'emails', 'empresaTipo', 'empresaId', 'instaladoraIds', 'fuente', 'observaciones'],
};

/** Prepara los datos para crear (solo campos con valor). */
export function datosParaCrear(coleccion: ColeccionComercial, datos: Record<string, unknown>): Record<string, unknown> {
  const permitidos = Object.fromEntries(Object.entries(datos).filter(([k]) => CAMPOS[coleccion].includes(k)));
  return limpiar(permitidos);
}

/** Prepara los datos para actualizar: los campos vacíos se marcan para borrarse del documento. */
export function datosParaActualizar(coleccion: ColeccionComercial, datos: Record<string, unknown>): Record<string, unknown> {
  const conValor = datosParaCrear(coleccion, datos);
  const borrar = CAMPOS[coleccion].filter((k) => !(k in conValor));
  return { ...conValor, ...Object.fromEntries(borrar.map((k) => [k, deleteField()])) };
}

export async function crear(coleccion: ColeccionComercial, datos: Record<string, unknown>, autor?: string): Promise<string> {
  const ref = await addDoc(collection(base(), coleccion), {
    ...datosParaCrear(coleccion, datos),
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp(),
    ...(autor ? { creadoPor: autor } : {}),
  });
  return ref.id;
}

export async function actualizar(coleccion: ColeccionComercial, id: string, datos: Record<string, unknown>, autor?: string): Promise<void> {
  await updateDoc(doc(base(), coleccion, id), {
    ...datosParaActualizar(coleccion, datos),
    actualizadoEn: serverTimestamp(),
    ...(autor ? { actualizadoPor: autor } : {}),
  });
}

export const guardarConstructora = (id: string | null, c: Omit<Constructora, 'id'>, autor?: string) =>
  id ? actualizar('constructoras', id, c as never, autor).then(() => id) : crear('constructoras', c as never, autor);
export const guardarRelacion = (id: string | null, r: Omit<Relacion, 'id'>, autor?: string) =>
  id ? actualizar('relaciones', id, r as never, autor).then(() => id) : crear('relaciones', r as never, autor);
export const guardarObra = (id: string | null, o: Omit<Obra, 'id'>, autor?: string) =>
  id ? actualizar('obras', id, o as never, autor).then(() => id) : crear('obras', o as never, autor);
export const guardarOportunidad = (id: string | null, o: Omit<Oportunidad, 'id'>, autor?: string) =>
  id ? actualizar('oportunidades', id, o as never, autor).then(() => id) : crear('oportunidades', o as never, autor);

export const guardarContacto = (id: string | null, c: Omit<Contacto, 'id'>, autor?: string) =>
  id ? actualizar('contactos', id, c as never, autor).then(() => id) : crear('contactos', c as never, autor);

/** Crea varios contactos de una vez (importación desde el teléfono). */
export async function crearContactos(lista: Array<Omit<Contacto, 'id'>>, autor?: string): Promise<number> {
  const b = base();
  for (let i = 0; i < lista.length; i += 400) {
    const lote = writeBatch(b);
    for (const c of lista.slice(i, i + 400)) {
      lote.set(doc(collection(b, 'contactos')), {
        ...datosParaCrear('contactos', c as never),
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
        ...(autor ? { creadoPor: autor } : {}),
      });
    }
    await lote.commit();
  }
  return lista.length;
}

/** Asigna o quita un jefe de obra en varias obras (solo toca el campo jefeObraIds). */
export async function asignarJefeObra(contactoId: string, anadir: string[], quitar: string[]): Promise<void> {
  if (!anadir.length && !quitar.length) return;
  const lote = writeBatch(base());
  for (const o of anadir) lote.update(doc(base(), 'obras', o), { jefeObraIds: arrayUnion(contactoId), actualizadoEn: serverTimestamp() });
  for (const o of quitar) lote.update(doc(base(), 'obras', o), { jefeObraIds: arrayRemove(contactoId), actualizadoEn: serverTimestamp() });
  await lote.commit();
}

/** Escucha una colección completa (son colecciones pequeñas). Devuelve la función para dejar de escuchar. */
export function escuchar<T>(coleccion: ColeccionComercial, alCambiar: (items: T[]) => void, alFallar: (e: Error) => void): () => void {
  return onSnapshot(
    collection(base(), coleccion),
    (snap) => alCambiar(snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T)),
    alFallar,
  );
}

// ---------- Notas (solo se añaden) ----------

export async function agregarNota(entidadTipo: TipoEntidad, entidadId: string, texto: string, autor?: string): Promise<void> {
  const t = texto.trim();
  if (!t) throw new Error('La nota está vacía');
  await addDoc(collection(base(), COLECCIONES.notas), { entidadTipo, entidadId, texto: t, creadaEn: serverTimestamp(), ...(autor ? { autor } : {}) });
}

export function escucharNotas(entidadTipo: TipoEntidad, entidadId: string, alCambiar: (n: Nota[]) => void, alFallar: (e: Error) => void) {
  const q = query(collection(base(), COLECCIONES.notas), where('entidadTipo', '==', entidadTipo), where('entidadId', '==', entidadId));
  return onSnapshot(
    q,
    (snap) =>
      alCambiar(
        snap.docs
          .map((d) => {
            const x = d.data();
            return { id: d.id, entidadTipo: x.entidadTipo, entidadId: x.entidadId, texto: x.texto, autor: x.autor, creadaEn: x.creadaEn?.toMillis?.() } as Nota;
          })
          // Las recién creadas (sin hora del servidor aún) van arriba.
          .sort((a, b) => (b.creadaEn ?? Number.MAX_SAFE_INTEGER) - (a.creadaEn ?? Number.MAX_SAFE_INTEGER)),
      ),
    alFallar,
  );
}
