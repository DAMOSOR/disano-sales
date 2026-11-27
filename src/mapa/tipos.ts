/** Datos de una empresa necesarios para el mapa. Los campos opcionales pueden faltar. */
export interface EmpresaMapa {
  id: string;
  nombre: string;
  direccion?: string;
  municipio?: string;
  provincia?: 'Valencia' | 'Castellón';
  telefono?: string;
  lat: number;
  lng: number;
  /** true si es un dato ficticio para probar el mapa. */
  prueba?: boolean;
}
