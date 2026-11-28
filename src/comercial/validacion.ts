import { PROVINCIAS, type Constructora, type Obra, type Oportunidad, type Relacion } from './tipos';

/** Devuelve un objeto {campo: mensaje} con los errores. Vacío = válido. */
export type Errores = Record<string, string>;

const vacio = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** El C.P. debe corresponder a la provincia (46 Valencia, 12 Castellón). */
export function cpCoherente(cp: string | undefined, provincia: string | undefined): boolean {
  if (vacio(cp) || vacio(provincia)) return true;
  return (provincia === 'Valencia' && /^46\d{3}$/.test(cp!)) || (provincia === 'Castellón' && /^12\d{3}$/.test(cp!));
}

export function validarConstructora(c: Partial<Constructora>): Errores {
  const e: Errores = {};
  if (vacio(c.nombre)) e.nombre = 'El nombre es obligatorio.';
  if (vacio(c.fuente)) e.fuente = 'Indica de dónde procede la información.';
  if (!vacio(c.provincia) && !PROVINCIAS.includes(c.provincia as never)) e.provincia = 'Solo Valencia o Castellón.';
  if (!vacio(c.cp) && !/^\d{5}$/.test(c.cp!)) e.cp = 'El código postal tiene 5 cifras.';
  else if (!cpCoherente(c.cp, c.provincia)) e.cp = 'El código postal no corresponde a la provincia.';
  if (!vacio(c.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email!)) e.email = 'Email no válido.';
  if (!vacio(c.cif) && !/^[A-Z0-9]{9}$/i.test(c.cif!.replace(/[\s.-]/g, ''))) e.cif = 'El CIF/NIF tiene 9 caracteres.';
  return e;
}

/** Una relación nunca se crea sin evidencia; para VERIFICADA además hace falta la fecha de comprobación. */
export function validarRelacion(r: Partial<Relacion>): Errores {
  const e: Errores = {};
  if (vacio(r.constructoraId)) e.constructoraId = 'Elige la constructora.';
  if (vacio(r.instaladoraId)) e.instaladoraId = 'Elige la instaladora.';
  if (vacio(r.tipo)) e.tipo = 'Indica el tipo de relación.';
  if (vacio(r.fuente)) e.fuente = 'Indica la fuente o evidencia de la relación.';
  if (!vacio(r.fechaComprobacion) && !FECHA.test(r.fechaComprobacion!)) e.fechaComprobacion = 'Fecha no válida.';
  if (r.estado === 'VERIFICADA' && vacio(r.fechaComprobacion)) e.fechaComprobacion = 'Para VERIFICADA indica la fecha de comprobación.';
  return e;
}

export function validarObra(o: Partial<Obra>): Errores {
  const e: Errores = {};
  if (vacio(o.nombre)) e.nombre = 'El nombre de la obra es obligatorio.';
  if (vacio(o.fuente)) e.fuente = 'Indica de dónde procede la información.';
  if (!vacio(o.provincia) && !PROVINCIAS.includes(o.provincia as never)) e.provincia = 'Solo Valencia o Castellón.';
  if (o.importe !== undefined && (Number.isNaN(o.importe) || o.importe < 0)) e.importe = 'Importe no válido.';
  if (!vacio(o.fechaAdjudicacion) && !FECHA.test(o.fechaAdjudicacion!)) e.fechaAdjudicacion = 'Fecha no válida.';
  if (!vacio(o.enlaceExpediente) && !/^https?:\/\//i.test(o.enlaceExpediente!)) e.enlaceExpediente = 'El enlace debe empezar por http:// o https://';
  return e;
}

export function validarOportunidad(o: Partial<Oportunidad>): Errores {
  const e: Errores = {};
  if (vacio(o.obraId) && vacio(o.constructoraId) && vacio(o.instaladoraId))
    e.obraId = 'Relaciona la oportunidad con una obra, una constructora o una instaladora.';
  if (o.importeEstimado !== undefined && (Number.isNaN(o.importeEstimado) || o.importeEstimado < 0)) e.importeEstimado = 'Importe no válido.';
  if (!vacio(o.fechaProximaAccion) && !FECHA.test(o.fechaProximaAccion!)) e.fechaProximaAccion = 'Fecha no válida.';
  return e;
}

/** Quita campos vacíos y espacios sobrantes para no guardar cadenas vacías ni "Aldaia ". */
export function limpiar<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(o)
      .map(([k, v]) => [k, typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v])
      .filter(([, v]) => !vacio(v) && !(typeof v === 'number' && Number.isNaN(v))),
  ) as Partial<T>;
}
