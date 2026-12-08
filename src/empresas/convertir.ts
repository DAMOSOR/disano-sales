import type { Empresa } from './tipos';

const texto = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined);

/** Convierte un documento de Firestore en Empresa, sin inventar valores que no existan. */
export function documentoAEmpresa(id: string, d: Record<string, unknown>): Empresa {
  const ubic = d.ubicacion as { lat?: unknown; lng?: unknown } | null | undefined;
  const dup = d.duplicado as Empresa['duplicado'] | null | undefined;
  return {
    id,
    nombre: texto(d.nombre) ?? '(sin nombre)',
    direccion: texto(d.direccion),
    cp: texto(d.cp),
    municipio: texto(d.municipio),
    provincia: texto(d.provincia),
    telefono: texto(d.telefono),
    email: texto(d.email),
    web: texto(d.web),
    actividad: texto(d.actividad),
    servicios: Array.isArray(d.servicios) ? d.servicios.filter((s): s is string => typeof s === 'string') : undefined,
    fuente: texto(d.fuente),
    urlFuente: texto(d.urlFuente),
    lat: typeof ubic?.lat === 'number' ? ubic.lat : undefined,
    lng: typeof ubic?.lng === 'number' ? ubic.lng : undefined,
    duplicado: dup && (dup.estado === 'PROBABLE' || dup.estado === 'POSIBLE') ? dup : undefined,
    estadoVerificacion: d.estadoVerificacion === 'VERIFICADA' ? 'VERIFICADA' : undefined,
    vip: d.vip === true ? true : undefined,
    rankingSector: typeof d.rankingSector === 'number' ? d.rankingSector : undefined,
  };
}
