import type { EmpresaMapa } from './tipos';

/** Minúsculas y sin tildes, para buscar "castellon" y encontrar "Castellón". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Filtra por nombre de empresa o municipio. Todas las palabras deben aparecer. */
export function buscarEmpresas(empresas: EmpresaMapa[], consulta: string): EmpresaMapa[] {
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return empresas;
  return empresas.filter((e) => {
    const texto = normalizar(`${e.nombre} ${e.municipio ?? ''}`);
    return palabras.every((p) => texto.includes(p));
  });
}

/** Enlace que abre la ubicación en Google Maps (app en Android, web en ordenador). */
export function enlaceGoogleMaps(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

/** Enlace para llamar por teléfono, quitando espacios y guiones. */
export function enlaceTelefono(telefono: string): string {
  return `tel:${telefono.replace(/[^\d+]/g, '')}`;
}
