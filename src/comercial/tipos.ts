import type { NombreProvincia } from '../espacio/zonas';

/**
 * Modelo de datos comercial (Fase 4). Colecciones de Firestore:
 *  - constructoras   · empresas constructoras (alta manual o importación de un listado facilitado)
 *  - relaciones      · constructora ↔ instaladora, SIEMPRE con fuente (evidencia)
 *  - obras           · obras con varias empresas relacionadas
 *  - oportunidades   · oportunidades de iluminación DISANO
 *  - notas           · notas comerciales (solo se añaden; no se borran desde la app)
 * La colección "empresas" (instaladoras) no se modifica.
 */

/** Cada usuario trabaja solo con las de su zona: ver provinciasActivas(). */
export type Provincia = NombreProvincia;

export const ESTADOS_VERIFICACION = ['PENDIENTE DE VERIFICAR', 'VERIFICADA'] as const;
export type EstadoVerificacion = (typeof ESTADOS_VERIFICACION)[number];

export interface Ubicacion {
  lat: number;
  lng: number;
  origen: string;
}

export interface Constructora {
  id: string;
  nombre: string;
  cif?: string;
  direccion?: string;
  cp?: string;
  municipio?: string;
  provincia?: Provincia;
  telefono?: string;
  email?: string;
  web?: string;
  contacto?: string;
  fuente?: string;
  observaciones?: string;
  estadoVerificacion: EstadoVerificacion;
  /** Solo si la dirección se verificó al portal exacto. */
  ubicacion?: Ubicacion;
  /** Cliente VIP: sale con corona en el mapa. */
  vip?: boolean;
}

export const ESTADOS_RELACION = ['PENDIENTE DE CONFIRMACIÓN', 'VERIFICADA', 'DESCARTADA'] as const;
export type EstadoRelacion = (typeof ESTADOS_RELACION)[number];

export const TIPOS_RELACION = [
  'Subcontrata eléctrica en obra',
  'Colaboración habitual',
  'Colaboración puntual',
  'Otra',
] as const;

export interface Relacion {
  id: string;
  constructoraId: string;
  instaladoraId: string;
  obraId?: string;
  tipo: string;
  /** Evidencia de la relación: obligatoria. */
  fuente: string;
  /** AAAA-MM-DD */
  fechaComprobacion?: string;
  observaciones?: string;
  estado: EstadoRelacion;
}

export const ESTADOS_OBRA = [
  'EN ESTUDIO',
  'LICITACIÓN PUBLICADA',
  'ADJUDICADA',
  'EN EJECUCIÓN',
  'FINALIZADA',
  'DESCARTADA',
] as const;
export type EstadoObra = (typeof ESTADOS_OBRA)[number];

export interface Obra {
  id: string;
  nombre: string;
  municipio?: string;
  provincia?: Provincia;
  direccion?: string;
  cp?: string;
  /** Solo si la dirección se ha verificado (portal exacto): entonces sale en el mapa. */
  ubicacion?: Ubicacion;
  constructoraIds: string[];
  instaladoraIds: string[];
  /** Jefes de obra (colección "contactos") que llevan esta obra. */
  jefeObraIds: string[];
  promotor?: string;
  importe?: number;
  /** AAAA-MM-DD */
  fechaAdjudicacion?: string;
  estado: EstadoObra;
  fuente: string;
  enlaceExpediente?: string;
  observaciones?: string;
}

export const POTENCIALES = ['SIN VALORAR', 'BAJO', 'MEDIO', 'ALTO'] as const;
export const ESTADOS_OPORTUNIDAD = ['NUEVA', 'EN CONTACTO', 'OFERTA ENVIADA', 'GANADA', 'PERDIDA', 'DESCARTADA'] as const;
export type EstadoOportunidad = (typeof ESTADOS_OPORTUNIDAD)[number];

export interface Oportunidad {
  id: string;
  obraId?: string;
  constructoraId?: string;
  instaladoraId?: string;
  contacto?: string;
  potencial: (typeof POTENCIALES)[number];
  importeEstimado?: number;
  estado: EstadoOportunidad;
  proximaAccion?: string;
  /** AAAA-MM-DD */
  fechaProximaAccion?: string;
  observaciones?: string;
}

export const ROLES_CONTACTO = ['JEFE DE OBRA', 'RESPONSABLE DE INSTALADORA', 'OTRO'] as const;
export type RolContacto = (typeof ROLES_CONTACTO)[number];

/** Persona de contacto (jefe de obra, responsable de instaladora…), unida a su empresa. */
export interface Contacto {
  id: string;
  nombre: string;
  rol: RolContacto;
  /** Cargo libre (p. ej. «Encargado», «Gerente»). */
  cargo?: string;
  telefonos: string[];
  emails: string[];
  empresaTipo?: 'constructora' | 'instaladora';
  empresaId?: string;
  /** Jefes de obra: instaladoras eléctricas con las que trabaja. */
  instaladoraIds: string[];
  fuente: string;
  observaciones?: string;
}

/** Recordatorio con mensaje, aparte de las notas. */
export type TipoRecordatorio = 'obra' | 'constructora' | 'instaladora';
export interface Recordatorio {
  id: string;
  entidadTipo: TipoRecordatorio;
  entidadId: string;
  mensaje: string;
  /** Fecha y hora local: "AAAA-MM-DDTHH:MM". */
  fecha: string;
  hecho?: boolean;
}

export type TipoEntidad = 'constructora' | 'instaladora' | 'obra' | 'oportunidad' | 'contacto';

export interface Nota {
  id: string;
  entidadTipo: TipoEntidad;
  entidadId: string;
  texto: string;
  autor?: string;
  /** Milisegundos (se guarda como marca de tiempo del servidor). */
  creadaEn?: number;
}
