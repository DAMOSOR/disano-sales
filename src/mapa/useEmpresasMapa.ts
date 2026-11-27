import { EMPRESAS_PRUEBA } from './datosPrueba';
import type { EmpresaMapa } from './tipos';

/**
 * Origen de las empresas que muestra el mapa.
 * FASE 2: solo empresas ficticias de prueba.
 * FASE 3: aquí se leerán las empresas reales de Firestore y se quitarán las de prueba.
 */
export function useEmpresasMapa(): { empresas: EmpresaMapa[]; sonDePrueba: boolean } {
  return { empresas: EMPRESAS_PRUEBA, sonDePrueba: true };
}
