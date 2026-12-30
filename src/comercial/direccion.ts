import { provinciasActivas } from '../espacio/espacio';
import { DATOS_PROVINCIA, type NombreProvincia } from '../espacio/zonas';

/** Dirección escrita en una sola línea: «C/ Colón 12, 46004 València». */

export interface DireccionPartes {
  direccion?: string;
  cp?: string;
  municipio?: string;
  provincia?: NombreProvincia;
}

/** Provincia del C.P., solo si es de la zona del usuario. */
export function provinciaDeCp(cp: string | undefined): DireccionPartes['provincia'] {
  if (!cp) return undefined;
  if (!/^\d{5}$/.test(cp)) return undefined;
  return provinciasActivas().find((p) => DATOS_PROVINCIA[p].cp === cp.slice(0, 2));
}

/** ¿Son distintas dos ubicaciones (o una existe y la otra no)? */
export function cambiaUbicacion(a?: { lat: number; lng: number }, b?: { lat: number; lng: number }): boolean {
  return a?.lat !== b?.lat || a?.lng !== b?.lng;
}

/** Separa calle, C.P. y municipio. Si no hay C.P., todo queda como dirección. */
export function separarDireccion(linea: string): DireccionPartes {
  const t = linea.replace(/\s+/g, ' ').trim();
  if (!t) return {};
  const m = t.match(/^(.*?)[,\s]+(\d{5})\b[,\s]*(.*)$/);
  if (!m) return { direccion: t };
  const direccion = m[1].replace(/[,\s]+$/, '').trim() || undefined;
  const cp = m[2];
  // Lo que añade Google al copiar: «…, Albacete, España» o «Almansa, Albacete». La provincia final solo se quita
  // si va detrás del municipio: «02002 Albacete» o «46004 Valencia» son el propio municipio.
  const municipio =
    m[3]
      .replace(/[,\s]+(españa|spain)\.?$/i, '')
      .replace(/^\(|\)$/g, '')
      .replace(/^(.+?)[,\s]+\(?(valencia|val[eè]ncia|castell[oó]n|castell[oó]|albacete|alicante|alacant|(?:regi[oó]n de )?murcia)\)?$/i, '$1')
      .replace(/[,\s]+$/, '')
      .trim() || undefined;
  return { direccion, cp, municipio, provincia: provinciaDeCp(cp) };
}

export function unirDireccion(p: DireccionPartes): string {
  const lugar = [p.cp, p.municipio].filter(Boolean).join(' ');
  return [p.direccion, lugar].filter(Boolean).join(', ');
}
