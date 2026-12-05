import { useComercial } from '../comercial/ComercialContext';
import { useEmpresas } from '../empresas/EmpresasContext';

export interface EmpresaDeObra {
  tipo: 'constructora' | 'instaladora';
  nombre: string;
  vip?: boolean;
}

/** Da las constructoras e instaladoras de una obra, tengan o no ubicación en el mapa. */
export function useEmpresasDeObra(): (obraId: string) => EmpresaDeObra[] {
  const { obras, constructoras } = useComercial();
  const { empresas } = useEmpresas();
  return (obraId) => {
    const obra = obras.find((o) => o.id === obraId);
    const de = (ids: string[] | undefined, lista: Array<{ id: string; nombre: string; vip?: boolean }>, tipo: EmpresaDeObra['tipo']) =>
      (ids ?? []).flatMap((x) => lista.filter((e) => e.id === x).map((e) => ({ tipo, nombre: e.nombre, vip: e.vip === true })));
    return [...de(obra?.constructoraIds, constructoras, 'constructora'), ...de(obra?.instaladoraIds, empresas, 'instaladora')];
  };
}
