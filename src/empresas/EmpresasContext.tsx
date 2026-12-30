import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, doc, getDocFromServer, getDocs, getDocsFromCache, getDocsFromServer } from 'firebase/firestore';
import { db } from '../firebase/config';
import { COLECCIONES } from '../firebase/colecciones';
import { claveLocal, rutaColeccion } from '../espacio/espacio';
import { documentoAEmpresa } from './convertir';
import type { Empresa } from './tipos';
import { hayCargaNueva, milisDe } from './cargaNueva';

/** Tiempo durante el que se reutiliza la copia local antes de volver a pedir al servidor. */
const REFRESCO_MS = 12 * 60 * 60 * 1000;
const CLAVE_SYNC = 'disano-empresas-sync';

interface EstadoEmpresas {
  empresas: Empresa[];
  cargando: boolean;
  error: string;
  /** Fecha de la última descarga desde el servidor. */
  actualizadoEn: Date | null;
  /** true si los datos vienen de la copia local (p. ej. sin conexión). */
  desdeCache: boolean;
  actualizar: () => Promise<void>;
  /** Relee la copia local (incluye altas/ediciones/bajas recién hechas) sin gastar lecturas. */
  recargarLocal: () => Promise<void>;
}

const Contexto = createContext<EstadoEmpresas | null>(null);

/** Convierte los documentos y oculta las instaladoras marcadas como eliminadas. */
function aLista(docs: Array<{ id: string; data: () => Record<string, unknown> }>): Empresa[] {
  return docs
    .filter((d) => d.data().eliminada !== true)
    .map((d) => documentoAEmpresa(d.id, d.data()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

function leerMarca(): number {
  try {
    return Number(localStorage.getItem(claveLocal(CLAVE_SYNC))) || 0;
  } catch {
    return 0;
  }
}
function guardarMarca(t: number) {
  try {
    localStorage.setItem(claveLocal(CLAVE_SYNC), String(t));
  } catch {
    /* sin almacenamiento: se volverá a descargar la próxima vez */
  }
}

export function EmpresasProvider({ children }: { children: ReactNode }) {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null);
  const [desdeCache, setDesdeCache] = useState(false);

  const cargar = useCallback(async (forzarServidor: boolean) => {
    if (!db) {
      setError('Firebase no está configurado');
      setCargando(false);
      return;
    }
    setCargando(true);
    setError('');
    const ref = collection(db, rutaColeccion(COLECCIONES.empresas));
    const marca = leerMarca();
    try {
      let snap = null;
      // 1) Copia local reciente: no gasta lecturas.
      if (!forzarServidor && marca && Date.now() - marca < REFRESCO_MS) {
        try {
          // Una sola lectura: ¿se han cargado empresas desde el ordenador después de la última descarga?
          const meta = await getDocFromServer(doc(db, rutaColeccion(COLECCIONES.meta), 'empresas'));
          if (hayCargaNueva(milisDe(meta.data()?.actualizadoEn), marca)) throw new Error('carga nueva');
        } catch (e) {
          // Sin conexión o sin marca: se sigue con la copia local. Con carga nueva: se descarga del servidor.
          if (e instanceof Error && e.message === 'carga nueva') forzarServidor = true;
        }
      }
      if (!forzarServidor && marca && Date.now() - marca < REFRESCO_MS) {
        try {
          const local = await getDocsFromCache(ref);
          if (!local.empty) snap = local;
        } catch {
          /* no hay copia local */
        }
      }
      const vieneDeCache = Boolean(snap);
      // 2) Servidor (o caché si no hay conexión).
      if (!snap) {
        snap = forzarServidor ? await getDocsFromServer(ref) : await getDocs(ref);
        if (!snap.metadata.fromCache) guardarMarca(Date.now());
      }
      setEmpresas(aLista(snap.docs));
      setDesdeCache(vieneDeCache || snap.metadata.fromCache);
      setActualizadoEn(leerMarca() ? new Date(leerMarca()) : null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/permission|insufficient/i.test(msg) ? 'Sin permiso para leer las empresas. Vuelve a iniciar sesión.' : 'No se han podido cargar las empresas. Comprueba la conexión.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  const actualizar = useCallback(() => cargar(true), [cargar]);
  const recargarLocal = useCallback(async () => {
    if (!db) return;
    try {
      setEmpresas(aLista((await getDocsFromCache(collection(db, rutaColeccion(COLECCIONES.empresas)))).docs));
    } catch {
      await cargar(true);
    }
  }, [cargar]);

  return (
    <Contexto.Provider value={{ empresas, cargando, error, actualizadoEn, desdeCache, actualizar, recargarLocal }}>
      {children}
    </Contexto.Provider>
  );
}

export function useEmpresas(): EstadoEmpresas {
  const c = useContext(Contexto);
  if (!c) throw new Error('useEmpresas debe usarse dentro de EmpresasProvider');
  return c;
}
