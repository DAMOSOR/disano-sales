import { provinciaDe } from './provincia';

/** Minúsculas y sin tildes, para buscar "castellon" y encontrar "Castellón". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Nombres con los que se puede buscar cada provincia (castellano y valenciano). */
const NOMBRES_PROVINCIA = { Valencia: 'valencia', 'Castellón': 'castellon castello', Albacete: 'albacete' } as const;

/**
 * Filtra por nombre de empresa, municipio o provincia (deducida del C.P.). Todas las palabras deben aparecer.
 * Así "castellon" encuentra también las de Vila-real, Onda o "Castelló de la Plana".
 */
export function buscarEmpresas<T extends { nombre: string; municipio?: string; cp?: string; provincia?: string }>(empresas: T[], consulta: string): T[] {
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return empresas;
  return empresas.filter((e) => {
    const prov = provinciaDe(e);
    const texto = normalizar(`${e.nombre} ${e.municipio ?? ''} ${prov ? NOMBRES_PROVINCIA[prov] : ''}`);
    return palabras.every((p) => texto.includes(p));
  });
}

/** Enlace que abre la ubicación en Google Maps (app en Android, web en ordenador). */
export function enlaceGoogleMaps(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

/** Enlace que abre Google Maps con la ruta hasta el punto. */
export function enlaceComoLlegar(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Busca la dirección escrita en Google Maps (para empresas sin coordenadas verificadas). */
export function enlaceBuscarDireccion(partes: Array<string | undefined>): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(partes.filter(Boolean).join(', '))}`;
}

/** Nombre sin la forma jurídica final («SL», «Sociedad Limitada»…), para buscarlo mejor en Google Maps. */
export function nombreSinFormaJuridica(nombre: string): string {
  const limpio = nombre
    .replace(/[\s,]+(sociedad limitada( laboral| profesional)?|sociedad an[oó]nima|s\.?\s?l\.?\s?[lup]?\.?|s\.?\s?a\.?|c\.?\s?b\.?)[.\s]*$/i, '')
    .trim();
  return limpio || nombre.trim();
}

/** Busca la empresa en Google Maps por su nombre y lo que se sepa de su dirección. */
export function enlaceBuscarEmpresa(e: { nombre: string; direccion?: string; cp?: string; municipio?: string; provincia?: string }): string {
  return enlaceBuscarDireccion([nombreSinFormaJuridica(e.nombre), e.direccion, e.cp, e.municipio, e.provincia]);
}

/** Enlace para llamar por teléfono, quitando espacios y guiones. */
export function enlaceTelefono(telefono: string): string {
  return `tel:${telefono.replace(/[^\d+]/g, '')}`;
}

/** Asegura que una web tenga protocolo para poder abrirla. */
export function enlaceWeb(web: string): string {
  return /^https?:\/\//i.test(web) ? web : `https://${web}`;
}
