import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDocs,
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
import { rutaColeccion } from '../espacio/espacio';
import { limpiar } from './validacion';
import type { Constructora, Contacto, Nota, Obra, Oportunidad, Recordatorio, Relacion, TipoEntidad } from './tipos';

/**
 * Acceso a Firestore del módulo comercial.
 * - Al actualizar SOLO se tocan los campos que trae el formulario: lo que no se edita se conserva.
 *   Un campo enviado vacío se elimina del documento (no se guardan cadenas vacías).
 * - Eliminar una empresa es siempre una acción confirmada por el usuario (ver eliminarEmpresa).
 */

type ColeccionComercial = 'constructoras' | 'relaciones' | 'obras' | 'oportunidades' | 'contactos' | 'empresas' | 'recordatorios';

function base(): Firestore {
  if (!db) throw new Error('Firebase no está configurado');
  return db;
}

/** Campos editables de cada colección (para saber qué borrar si se vacían). */
const CAMPOS: Record<ColeccionComercial, string[]> = {
  constructoras: ['nombre', 'cif', 'direccion', 'cp', 'municipio', 'provincia', 'telefono', 'email', 'web', 'contacto', 'fuente', 'observaciones', 'estadoVerificacion', 'ubicacion', 'vip'],
  relaciones: ['constructoraId', 'instaladoraId', 'obraId', 'tipo', 'fuente', 'fechaComprobacion', 'observaciones', 'estado'],
  obras: ['nombre', 'municipio', 'provincia', 'direccion', 'cp', 'ubicacion', 'constructoraIds', 'instaladoraIds', 'jefeObraIds', 'promotor', 'importe', 'fechaAdjudicacion', 'estado', 'fuente', 'enlaceExpediente', 'observaciones'],
  oportunidades: ['obraId', 'constructoraId', 'instaladoraId', 'contacto', 'potencial', 'importeEstimado', 'estado', 'proximaAccion', 'fechaProximaAccion', 'observaciones'],
  contactos: ['nombre', 'rol', 'cargo', 'telefonos', 'emails', 'empresaTipo', 'empresaId', 'instaladoraIds', 'fuente', 'observaciones'],
  recordatorios: ['entidadTipo', 'entidadId', 'mensaje', 'fecha', 'hecho'],
  // Instaladoras (alta y edición desde la app).
  empresas: ['nombre', 'direccion', 'cp', 'municipio', 'provincia', 'ubicacion', 'geoEstado', 'geoDetalle', 'estadoVerificacion', 'fuente', 'vip'],
};

/** Prepara los datos para crear (solo campos con valor). */
export function datosParaCrear(coleccion: ColeccionComercial, datos: Record<string, unknown>): Record<string, unknown> {
  const permitidos = Object.fromEntries(Object.entries(datos).filter(([k]) => CAMPOS[coleccion].includes(k)));
  return limpiar(permitidos);
}

/**
 * Prepara los datos para actualizar. Solo afecta a las claves presentes en "datos":
 * con valor → se guarda; vacía/undefined → se elimina. Las claves ausentes NO se tocan.
 */
export function datosParaActualizar(coleccion: ColeccionComercial, datos: Record<string, unknown>): Record<string, unknown> {
  const conValor = datosParaCrear(coleccion, datos);
  const borrar = Object.keys(datos).filter((k) => CAMPOS[coleccion].includes(k) && !(k in conValor));
  return { ...conValor, ...Object.fromEntries(borrar.map((k) => [k, deleteField()])) };
}

export async function crear(coleccion: ColeccionComercial, datos: Record<string, unknown>, autor?: string): Promise<string> {
  const ref = await addDoc(collection(base(), rutaColeccion(coleccion)), {
    ...datosParaCrear(coleccion, datos),
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp(),
    ...(autor ? { creadoPor: autor } : {}),
  });
  return ref.id;
}

export async function actualizar(coleccion: ColeccionComercial, id: string, datos: Record<string, unknown>, autor?: string): Promise<void> {
  await updateDoc(doc(base(), rutaColeccion(coleccion), id), {
    ...datosParaActualizar(coleccion, datos),
    actualizadoEn: serverTimestamp(),
    ...(autor ? { actualizadoPor: autor } : {}),
  });
}

export const guardarConstructora = (id: string | null, c: Partial<Omit<Constructora, 'id'>>, autor?: string) =>
  id ? actualizar('constructoras', id, c as never, autor).then(() => id) : crear('constructoras', c as never, autor);
export const guardarRelacion = (id: string | null, r: Omit<Relacion, 'id'>, autor?: string) =>
  id ? actualizar('relaciones', id, r as never, autor).then(() => id) : crear('relaciones', r as never, autor);
export const guardarObra = (id: string | null, o: Partial<Omit<Obra, 'id'>>, autor?: string) =>
  id ? actualizar('obras', id, o as never, autor).then(() => id) : crear('obras', o as never, autor);
export const guardarOportunidad = (id: string | null, o: Omit<Oportunidad, 'id'>, autor?: string) =>
  id ? actualizar('oportunidades', id, o as never, autor).then(() => id) : crear('oportunidades', o as never, autor);

export const guardarContacto = (id: string | null, c: Partial<Omit<Contacto, 'id'>>, autor?: string) =>
  id ? actualizar('contactos', id, c as never, autor).then(() => id) : crear('contactos', c as never, autor);

/** Instaladoras: alta y edición (colección "empresas"). */
export const guardarInstaladora = (id: string | null, datos: Record<string, unknown>, autor?: string) =>
  id ? actualizar('empresas', id, datos, autor).then(() => id) : crear('empresas', { fuente: 'Alta manual', ...datos }, autor);

/** Recordatorios: alta, edición (mensaje, fecha, hecho) y borrado. */
export const guardarRecordatorio = (id: string | null, r: Partial<Omit<Recordatorio, 'id'>>, autor?: string) =>
  id ? actualizar('recordatorios', id, r as never, autor).then(() => id) : crear('recordatorios', r as never, autor);
export async function eliminarRecordatorio(id: string): Promise<void> {
  const lote = writeBatch(base());
  lote.delete(doc(base(), rutaColeccion('recordatorios'), id));
  await lote.commit();
}

/** Crea varios contactos de una vez (importación desde el teléfono). Devuelve sus ids. */
export async function crearContactos(lista: Array<Omit<Contacto, 'id'>>, autor?: string): Promise<string[]> {
  const b = base();
  const ids: string[] = [];
  for (let i = 0; i < lista.length; i += 400) {
    const lote = writeBatch(b);
    for (const c of lista.slice(i, i + 400)) {
      const ref = doc(collection(b, rutaColeccion('contactos')));
      ids.push(ref.id);
      lote.set(ref, {
        ...datosParaCrear('contactos', c as never),
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
        ...(autor ? { creadoPor: autor } : {}),
      });
    }
    await lote.commit();
  }
  return ids;
}

/** Asigna o quita un jefe de obra en varias obras (solo toca el campo jefeObraIds). */
export async function asignarJefeObra(contactoId: string, anadir: string[], quitar: string[]): Promise<void> {
  if (!anadir.length && !quitar.length) return;
  const lote = writeBatch(base());
  for (const o of anadir) lote.update(doc(base(), rutaColeccion('obras'), o), { jefeObraIds: arrayUnion(contactoId), actualizadoEn: serverTimestamp() });
  for (const o of quitar) lote.update(doc(base(), rutaColeccion('obras'), o), { jefeObraIds: arrayRemove(contactoId), actualizadoEn: serverTimestamp() });
  await lote.commit();
}

/** Escucha una colección completa (son colecciones pequeñas). Devuelve la función para dejar de escuchar. */
export function escuchar<T>(coleccion: ColeccionComercial, alCambiar: (items: T[]) => void, alFallar: (e: Error) => void): () => void {
  return onSnapshot(
    collection(base(), rutaColeccion(coleccion)),
    (snap) => alCambiar(snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T)),
    alFallar,
  );
}

// ---------- Notas (solo se añaden) ----------

export async function agregarNota(entidadTipo: TipoEntidad, entidadId: string, texto: string, autor?: string): Promise<void> {
  const t = texto.trim();
  if (!t) throw new Error('La nota está vacía');
  await addDoc(collection(base(), rutaColeccion(COLECCIONES.notas)), { entidadTipo, entidadId, texto: t, creadaEn: serverTimestamp(), ...(autor ? { autor } : {}) });
}

export function escucharNotas(entidadTipo: TipoEntidad, entidadId: string, alCambiar: (n: Nota[]) => void, alFallar: (e: Error) => void) {
  const q = query(collection(base(), rutaColeccion(COLECCIONES.notas)), where('entidadTipo', '==', entidadTipo), where('entidadId', '==', entidadId));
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

// ---------- Eliminar una empresa (con confirmación previa en la pantalla) ----------

export interface PlanEliminacion {
  contactoIds: string[];
  relacionIds: string[];
  /** Obras que quedan sin ninguna empresa: se eliminan. */
  obrasEliminar: string[];
  /** Obras compartidas: solo se desvincula esta empresa (y sus jefes de obra). */
  obrasDesvincular: string[];
  oportunidadIds: string[];
}

/** Calcula qué se verá afectado al eliminar una empresa, para mostrarlo antes de confirmar. */
export function planEliminacion(
  tipo: 'constructora' | 'instaladora',
  id: string,
  d: { contactos: Contacto[]; relaciones: Relacion[]; obras: Obra[]; oportunidades: Oportunidad[] },
): PlanEliminacion {
  const campoObra = tipo === 'constructora' ? 'constructoraIds' : 'instaladoraIds';
  const obrasDe = d.obras.filter((o) => o[campoObra].includes(id));
  const sinOtraEmpresa = (o: Obra) => [...o.constructoraIds, ...o.instaladoraIds].every((x) => x === id);
  return {
    contactoIds: d.contactos.filter((c) => c.empresaTipo === tipo && c.empresaId === id).map((c) => c.id),
    relacionIds: d.relaciones.filter((r) => (tipo === 'constructora' ? r.constructoraId : r.instaladoraId) === id).map((r) => r.id),
    obrasEliminar: obrasDe.filter(sinOtraEmpresa).map((o) => o.id),
    obrasDesvincular: obrasDe.filter((o) => !sinOtraEmpresa(o)).map((o) => o.id),
    oportunidadIds: d.oportunidades.filter((p) => (tipo === 'constructora' ? p.constructoraId : p.instaladoraId) === id).map((p) => p.id),
  };
}

/**
 * Elimina una empresa y lo que depende de ella (contactos, relaciones, notas, obras propias).
 * Las instaladoras importadas de ASELEC/AIECS no se borran físicamente: se marcan como
 * eliminadas para que una futura reimportación no las vuelva a crear.
 */
export async function eliminarEmpresa(tipo: 'constructora' | 'instaladora', id: string, plan: PlanEliminacion, importada: boolean): Promise<void> {
  const b = base();
  const ops: Array<(lote: ReturnType<typeof writeBatch>) => void> = [];
  const campoObra = tipo === 'constructora' ? 'constructoraIds' : 'instaladoraIds';
  const campoOport = tipo === 'constructora' ? 'constructoraId' : 'instaladoraId';
  for (const c of plan.contactoIds) ops.push((l) => l.delete(doc(b, rutaColeccion('contactos'), c)));
  for (const r of plan.relacionIds) ops.push((l) => l.delete(doc(b, rutaColeccion('relaciones'), r)));
  for (const o of plan.obrasEliminar) ops.push((l) => l.delete(doc(b, rutaColeccion('obras'), o)));
  for (const o of plan.obrasDesvincular)
    ops.push((l) =>
      l.update(doc(b, rutaColeccion('obras'), o), {
        [campoObra]: arrayRemove(id),
        ...(plan.contactoIds.length ? { jefeObraIds: arrayRemove(...plan.contactoIds) } : {}),
        actualizadoEn: serverTimestamp(),
      }),
    );
  for (const p of plan.oportunidadIds) ops.push((l) => l.update(doc(b, rutaColeccion('oportunidades'), p), { [campoOport]: deleteField(), actualizadoEn: serverTimestamp() }));
  // Notas de la empresa, de sus contactos y de las obras que se eliminan.
  const entidades = [id, ...plan.contactoIds, ...plan.obrasEliminar];
  for (let i = 0; i < entidades.length; i += 30) {
    const notas = await getDocs(query(collection(b, rutaColeccion(COLECCIONES.notas)), where('entidadId', 'in', entidades.slice(i, i + 30))));
    notas.forEach((n) => ops.push((l) => l.delete(n.ref)));
    const recs = await getDocs(query(collection(b, rutaColeccion(COLECCIONES.recordatorios)), where('entidadId', 'in', entidades.slice(i, i + 30))));
    recs.forEach((r) => ops.push((l) => l.delete(r.ref)));
  }
  // La propia empresa.
  if (tipo === 'constructora') ops.push((l) => l.delete(doc(b, rutaColeccion('constructoras'), id)));
  else if (importada) ops.push((l) => l.update(doc(b, rutaColeccion('empresas'), id), { eliminada: true, eliminadaEn: serverTimestamp() }));
  else ops.push((l) => l.delete(doc(b, rutaColeccion('empresas'), id)));

  for (let i = 0; i < ops.length; i += 400) {
    const lote = writeBatch(b);
    ops.slice(i, i + 400).forEach((op) => op(lote));
    await lote.commit();
  }
}

/** Añade varios jefes de obra a una obra (solo toca jefeObraIds). */
export async function anadirJefesObra(obraId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await updateDoc(doc(base(), rutaColeccion('obras'), obraId), { jefeObraIds: arrayUnion(...ids), actualizadoEn: serverTimestamp() });
}

/** Quita jefes de obra de una obra (no borra a las personas). */
export async function quitarJefesObra(obraId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await updateDoc(doc(base(), rutaColeccion('obras'), obraId), { jefeObraIds: arrayRemove(...ids), actualizadoEn: serverTimestamp() });
}

/**
 * Elimina una obra, sus notas y sus recordatorios. No borra empresas ni jefes de obra:
 * las relaciones y oportunidades que la citaban solo pierden el enlace a la obra.
 */
export async function eliminarObra(id: string): Promise<void> {
  const b = base();
  const lote = writeBatch(b);
  const notas = await getDocs(query(collection(b, rutaColeccion(COLECCIONES.notas)), where('entidadId', '==', id)));
  notas.forEach((n) => lote.delete(n.ref));
  const recs = await getDocs(query(collection(b, rutaColeccion(COLECCIONES.recordatorios)), where('entidadId', '==', id)));
  recs.forEach((r) => lote.delete(r.ref));
  for (const col of ['relaciones', 'oportunidades'] as const) {
    const refs = await getDocs(query(collection(b, rutaColeccion(col)), where('obraId', '==', id)));
    refs.forEach((r) => lote.update(r.ref, { obraId: deleteField(), actualizadoEn: serverTimestamp() }));
  }
  lote.delete(doc(b, rutaColeccion('obras'), id));
  await lote.commit();
}

/** Elimina un contacto y lo quita de las obras que llevaba. */
export async function eliminarContacto(id: string, obraIds: string[]): Promise<void> {
  const b = base();
  const lote = writeBatch(b);
  for (const o of obraIds) lote.update(doc(b, rutaColeccion('obras'), o), { jefeObraIds: arrayRemove(id), actualizadoEn: serverTimestamp() });
  lote.delete(doc(b, rutaColeccion('contactos'), id));
  await lote.commit();
}

/**
 * Fecha (ms) de la última nota de cada obra o empresa, con clave "tipo:id".
 * Solo lee: se usa para sugerir a quién llevas tiempo sin atender.
 */
export async function fechasUltimaNota(): Promise<Map<string, number>> {
  const snap = await getDocs(collection(base(), rutaColeccion(COLECCIONES.notas)));
  const fechas = new Map<string, number>();
  snap.forEach((d) => {
    const x = d.data();
    const ms: number | undefined = x.creadaEn?.toMillis?.();
    if (!x.entidadTipo || !x.entidadId || ms === undefined) return;
    const clave = `${x.entidadTipo}:${x.entidadId}`;
    fechas.set(clave, Math.max(fechas.get(clave) ?? 0, ms));
  });
  return fechas;
}
