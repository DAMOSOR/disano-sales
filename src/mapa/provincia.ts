import { provinciaDeCp } from '../comercial/direccion';
import { provinciasActivas } from '../espacio/espacio';
import { DATOS_PROVINCIA, type NombreProvincia } from '../espacio/zonas';

export type Provincia = 'todas' | NombreProvincia;

/** Provincia de una empresa: por el código postal y, si no hay, por el texto de la provincia. */
export function provinciaDe(e: { cp?: string; provincia?: string }): NombreProvincia | undefined {
  const porCp = provinciaDeCp(e.cp == null ? undefined : String(e.cp).trim());
  if (porCp) return porCp;
  const p = String(e.provincia ?? '').toLowerCase();
  return provinciasActivas().find((n) => DATOS_PROVINCIA[n].texto.some((t) => p.includes(t)));
}
