import { DATOS_PROVINCIA, ZONAS, type NombreProvincia, type ZonaId } from './zonas';

/**
 * Espacio de datos activo. El administrador guarda en las colecciones de siempre (raíz de Firestore);
 * cada compañero, dentro de usuarios/{uid}/… Lo que de verdad impide ver los datos de otro son las
 * reglas de Firestore (firestore.rules), no este archivo.
 */
export interface Espacio {
  /** null = espacio del administrador (raíz). */
  uid: string | null;
  nombre: string;
  zona: ZonaId;
}

/** Cuenta administradora (el mismo UID que en firestore.rules). No es una clave. */
export const UID_ADMIN = '0vPH4RIo84XJB7WdyRCeKIRcWIF2';
export const ESPACIO_ADMIN: Espacio = { uid: null, nombre: 'Mi información', zona: 'levante' };

let activo: Espacio = ESPACIO_ADMIN;
export const espacioActivo = () => activo;
export function activarEspacio(e: Espacio) {
  activo = e;
}

/** Ruta de una colección dentro del espacio activo. */
export const rutaColeccion = (coleccion: string) => (activo.uid ? `usuarios/${activo.uid}/${coleccion}` : coleccion);
/** Clave de almacenamiento del móvil propia de cada espacio (la del administrador no cambia). */
export const claveLocal = (clave: string) => (activo.uid ? `${clave}:${activo.uid}` : clave);

// ---------- Zona del espacio activo ----------
export const provinciasActivas = (): readonly NombreProvincia[] => ZONAS[activo.zona].provincias;
export const centroProvincia = (p: NombreProvincia): [number, number] => [...DATOS_PROVINCIA[p].centro];

/** "Valencia, Castellón o Albacete" */
export function listaProvincias(union: 'o' | 'y' | 'ni', texto: (p: NombreProvincia) => string = (p) => p): string {
  const xs = provinciasActivas().map(texto);
  return `${xs.slice(0, -1).join(', ')} ${union} ${xs[xs.length - 1]}`;
}
/** "Valencia (46…), Castellón (12…) ni Albacete (02…)" */
export const listaCodigosPostales = () => listaProvincias('ni', (p) => `${p} (${DATOS_PROVINCIA[p].cp}…)`);

// ---------- El administrador entra en el espacio de un compañero ----------
const CLAVE_ELEGIDO = 'disano-espacio-elegido';

export function leerElegido(): Espacio | null {
  try {
    const e = JSON.parse(sessionStorage.getItem(CLAVE_ELEGIDO) ?? 'null') as Espacio | null;
    return e && typeof e.uid === 'string' && e.uid && e.zona in ZONAS ? e : null;
  } catch {
    return null;
  }
}

/** Cambia de espacio recargando la app, para que nunca se mezclen datos de los dos en pantalla. */
export function entrarEnEspacio(e: Espacio) {
  if (e.uid) sessionStorage.setItem(CLAVE_ELEGIDO, JSON.stringify(e));
  else sessionStorage.removeItem(CLAVE_ELEGIDO);
  window.location.hash = '#/mapa';
  window.location.reload();
}
