import type { Contacto, Obra, Relacion } from './tipos';

export interface EmpresaVinculada {
  id: string;
  /** Por dónde consta la relación (no se presupone ninguna). */
  vias: string[];
  /** true si hay una relación registrada VERIFICADA. */
  verificada: boolean;
}
/** @deprecated nombre anterior */
export type InstaladoraVinculada = EmpresaVinculada & { instaladoraId: string };

/**
 * Empresas del otro tipo vinculadas a una empresa, reuniendo TODO lo que consta:
 * relaciones registradas (no descartadas), obras compartidas y jefes de obra.
 */
export function empresasRelacionadas(
  tipo: 'constructora' | 'instaladora',
  id: string,
  relaciones: Relacion[],
  obras: Obra[],
  contactos: Contacto[],
): EmpresaVinculada[] {
  const m = new Map<string, EmpresaVinculada>();
  const anadir = (otra: string, via: string, verificada = false) => {
    const x = m.get(otra) ?? { id: otra, vias: [], verificada: false };
    if (!x.vias.includes(via)) x.vias.push(via);
    x.verificada ||= verificada;
    m.set(otra, x);
  };
  const esConstructora = tipo === 'constructora';
  for (const r of relaciones) {
    if ((esConstructora ? r.constructoraId : r.instaladoraId) !== id || r.estado === 'DESCARTADA') continue;
    anadir(esConstructora ? r.instaladoraId : r.constructoraId, r.estado === 'VERIFICADA' ? 'Relación verificada' : 'Relación pendiente de confirmar', r.estado === 'VERIFICADA');
  }
  for (const o of obras) {
    if (!(esConstructora ? o.constructoraIds : o.instaladoraIds).includes(id)) continue;
    (esConstructora ? o.instaladoraIds : o.constructoraIds).forEach((x) => anadir(x, `Obra: ${o.nombre}`));
  }
  // Jefes de obra de la empresa que indican con quién trabajan (dato anterior, se conserva).
  for (const c of contactos)
    if (esConstructora && c.empresaTipo === 'constructora' && c.empresaId === id) c.instaladoraIds.forEach((x) => anadir(x, `Jefe de obra: ${c.nombre}`));
  return [...m.values()];
}

/** Compatibilidad: instaladoras de una constructora. */
export function instaladorasDeConstructora(constructoraId: string, relaciones: Relacion[], obras: Obra[], contactos: Contacto[]): InstaladoraVinculada[] {
  return empresasRelacionadas('constructora', constructoraId, relaciones, obras, contactos).map((v) => ({ ...v, instaladoraId: v.id }));
}
