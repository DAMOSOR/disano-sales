import type { Ubicacion } from './tipos';

/**
 * Verifica una dirección con CartoCiudad (Instituto Geográfico Nacional).
 * Misma regla que con las instaladoras: solo se acepta si coinciden el NÚMERO DE PORTAL
 * y el CÓDIGO POSTAL. Nunca se usa el centro del municipio.
 */

const URL_IGN = 'https://www.cartociudad.es/geocoder/api/geocoder/candidates';

export interface DireccionAnalizada {
  calle?: string;
  numero?: number;
  motivo?: string;
}

export function analizarDireccion(dir: string | undefined): DireccionAnalizada {
  if (!dir || !dir.trim()) return { motivo: 'Falta la dirección.' };
  let d = dir.replace(/\s+/g, ' ').trim();
  if (/apartado|apdo\.?\s*(de\s*)?correos/i.test(d)) return { motivo: 'Un apartado de correos no es una ubicación física.' };
  if (/\bs\/?n\b|sin n[uú]mero/i.test(d)) return { motivo: 'La dirección no tiene número (s/n).' };
  // En polígonos manda la calle de dentro: «Pol. Ind. Campollano, C. B, 12» → «C. B, 12».
  const enPoligono = d.match(/,\s*((?:c\/|c\.|cl\.|calle|av\.?|avd\.?|avda\.?|avenida)\s*[^,]+?),?\s+(\d{1,4})\b/i);
  if (/^(pol|p\.\s*i|pi\b)/i.test(d) && enPoligono && !/\bnave\b/i.test(enPoligono[1])) d = `${enPoligono[1]}, ${enPoligono[2]}`;
  d = d
    .replace(/^cl\.\s*/i, 'Calle ')
    .replace(/^c\/\s*/i, 'Calle ')
    .replace(/^c\.\s*/i, 'Calle ')
    .replace(/^(avda|avd|av)\.?\s+/i, 'Avenida ')
    .replace(/^(pza|pl)\.?\s+/i, 'Plaza ')
    .replace(/^(ctra|crta)\.?\s+/i, 'Carretera ')
    .replace(/^(pº|p\.º|pso)\.?\s+/i, 'Paseo ')
    .replace(/^(cno|cmno)\.?\s+/i, 'Camino ');
  const m = d.match(/^(.*?)(?:,|\s)\s*(?:n[º°o]\.?\s*|num\.?\s*)?(\d{1,4})(?![\d.,]*\s*(?:km|m2))/i);
  if (!m || !m[1].trim() || /^(pol|p\.i|nave|parcela|local)\b/i.test(m[1].trim()))
    return { motivo: 'No se identifica la calle y el número de portal.' };
  return { calle: m[1].replace(/[,\s]+$/, '').trim(), numero: Number(m[2]) };
}

interface Candidato {
  type?: string;
  portalNumber?: number;
  postalCode?: string;
  address?: string;
  lat?: number;
  lng?: number;
}

export type ResultadoVerificacion = { ok: true; ubicacion: Ubicacion; detalle: string } | { ok: false; motivo: string };

export async function verificarDireccion(
  direccion: string | undefined,
  cp: string | undefined,
  municipio: string | undefined,
  buscar: (q: string) => Promise<Candidato[]> = consultarIgn,
): Promise<ResultadoVerificacion> {
  const a = analizarDireccion(direccion);
  if (!a.calle || a.numero === undefined) return { ok: false, motivo: a.motivo ?? 'Dirección no válida.' };
  if (!cp || !/^\d{5}$/.test(cp)) return { ok: false, motivo: 'Hace falta el código postal para verificar.' };
  if (!municipio) return { ok: false, motivo: 'Hace falta el municipio para verificar.' };
  const tieneTipo = /^(calle|carrer|avenida|avinguda|plaza|plaça|paseo|passeig|camino|camí|carretera|ronda|partida|barrio|grupo)\b/i.test(a.calle);
  const calles = tieneTipo ? [a.calle] : [a.calle, `Calle ${a.calle}`];
  for (const calle of calles) {
    // El C.P. no va en la consulta (el IGN falla si se incluye); se usa para comprobar.
    const candidatos = await buscar(`${calle} ${a.numero}, ${municipio}`);
    const exacto = candidatos.find(
      (c) => c.type === 'portal' && c.portalNumber === a.numero && c.postalCode === cp && typeof c.lat === 'number' && typeof c.lng === 'number',
    );
    if (exacto) {
      return {
        ok: true,
        ubicacion: { lat: Number(exacto.lat!.toFixed(6)), lng: Number(exacto.lng!.toFixed(6)), origen: 'CartoCiudad (IGN) – portal exacto' },
        detalle: exacto.address ?? '',
      };
    }
  }
  return { ok: false, motivo: `No se encuentra el portal ${a.numero} con el C.P. ${cp}. Revisa el número y el código postal, o usa «Marcar en el mapa».` };
}

async function consultarIgn(q: string): Promise<Candidato[]> {
  const r = await fetch(`${URL_IGN}?q=${encodeURIComponent(q)}&limit=10`);
  if (!r.ok) throw new Error(`El servicio del IGN no responde (${r.status})`);
  return r.json();
}
