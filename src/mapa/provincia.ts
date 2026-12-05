import { provinciaDeCp } from '../comercial/direccion';

export type Provincia = 'todas' | 'Valencia' | 'Castellón' | 'Albacete';

/** Provincia de una empresa: por el código postal y, si no hay, por el texto de la provincia. */
export function provinciaDe(e: { cp?: string; provincia?: string }): Exclude<Provincia, 'todas'> | undefined {
  const porCp = provinciaDeCp(e.cp == null ? undefined : String(e.cp).trim());
  if (porCp) return porCp;
  const p = String(e.provincia ?? '').toLowerCase();
  if (p.includes('castell')) return 'Castellón';
  if (p.includes('valen')) return 'Valencia';
  if (p.includes('albacete')) return 'Albacete';
  return undefined;
}
