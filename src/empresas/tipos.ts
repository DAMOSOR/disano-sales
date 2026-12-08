/** Empresa tal como se guarda en Firestore (colección "empresas"). Los campos opcionales pueden faltar. */
export interface Empresa {
  id: string;
  nombre: string;
  direccion?: string;
  cp?: string;
  municipio?: string;
  provincia?: string;
  telefono?: string;
  email?: string;
  web?: string;
  actividad?: string;
  servicios?: string[];
  fuente?: string;
  urlFuente?: string;
  /** Solo existen si la dirección se verificó al portal exacto. */
  lat?: number;
  lng?: number;
  duplicado?: {
    estado: 'PROBABLE' | 'POSIBLE';
    con: string[];
    motivo?: string;
    revisado?: boolean;
  };
  /** true si es un dato ficticio (solo en pruebas automáticas). */
  prueba?: boolean;
  /** «Datos comprobados» marcado por el usuario. */
  estadoVerificacion?: 'VERIFICADA';
  /** Cliente VIP: sale con corona en el mapa. */
  vip?: boolean;
  /** Puesto en el ranking del sector de su provincia (elEconomista), si se importó de ahí. */
  rankingSector?: number;
  /** En el mapa: tipo de empresa (por defecto, instaladora). */
  tipo?: 'instaladora' | 'constructora' | 'obra';
}

/** Empresa con coordenadas verificadas: la única que puede ir al mapa. */
export type EmpresaConUbicacion = Empresa & { lat: number; lng: number };

export function tieneUbicacion(e: Empresa): e is EmpresaConUbicacion {
  return typeof e.lat === 'number' && typeof e.lng === 'number';
}
