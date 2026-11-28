import type { Contacto, Obra, Relacion } from './tipos';

export interface InstaladoraVinculada {
  instaladoraId: string;
  /** Por dónde consta la relación (no se presupone ninguna). */
  vias: string[];
  /** true si hay una relación registrada VERIFICADA. */
  verificada: boolean;
}

/**
 * Instaladoras vinculadas a una constructora, reuniendo TODO lo que consta:
 * relaciones registradas (no descartadas), obras de la constructora y jefes de obra.
 */
export function instaladorasDeConstructora(
  constructoraId: string,
  relaciones: Relacion[],
  obras: Obra[],
  contactos: Contacto[],
): InstaladoraVinculada[] {
  const m = new Map<string, InstaladoraVinculada>();
  const anadir = (id: string, via: string, verificada = false) => {
    const x = m.get(id) ?? { instaladoraId: id, vias: [], verificada: false };
    if (!x.vias.includes(via)) x.vias.push(via);
    x.verificada ||= verificada;
    m.set(id, x);
  };
  for (const r of relaciones)
    if (r.constructoraId === constructoraId && r.estado !== 'DESCARTADA')
      anadir(r.instaladoraId, r.estado === 'VERIFICADA' ? 'Relación verificada' : 'Relación pendiente de confirmar', r.estado === 'VERIFICADA');
  for (const o of obras) if (o.constructoraIds.includes(constructoraId)) o.instaladoraIds.forEach((i) => anadir(i, `Obra: ${o.nombre}`));
  for (const c of contactos)
    if (c.empresaTipo === 'constructora' && c.empresaId === constructoraId) c.instaladoraIds.forEach((i) => anadir(i, `Jefe de obra: ${c.nombre}`));
  return [...m.values()];
}
