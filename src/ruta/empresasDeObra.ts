import { useComercial } from '../comercial/ComercialContext';
import { useEmpresas } from '../empresas/EmpresasContext';

/** Da los nombres de las constructoras e instaladoras de una obra, tengan o no ubicación en el mapa. */
export function useEmpresasDeObra(): (obraId: string) => string[] {
  const { obras, constructoras } = useComercial();
  const { empresas } = useEmpresas();
  return (obraId) => {
    const obra = obras.find((o) => o.id === obraId);
    const nombres = (ids: string[] | undefined, lista: Array<{ id: string; nombre: string }>, icono: string) =>
      (ids ?? []).flatMap((x) => lista.filter((e) => e.id === x).map((e) => `${icono} ${e.nombre}`));
    return [...nombres(obra?.constructoraIds, constructoras, '🏢'), ...nombres(obra?.instaladoraIds, empresas, '⚡')];
  };
}
