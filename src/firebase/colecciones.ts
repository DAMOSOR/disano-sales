/** Nombres de las colecciones de Firestore. */
export const COLECCIONES = {
  /** Instaladoras eléctricas (Fase 3). */
  empresas: 'empresas',
  constructoras: 'constructoras',
  relaciones: 'relaciones',
  obras: 'obras',
  oportunidades: 'oportunidades',
  notas: 'notas',
  recordatorios: 'recordatorios',
  /** Datos de control: meta/empresas guarda la fecha de la última carga desde el ordenador. */
  meta: 'meta',
  /** Visitas: una por cada parada de la ruta marcada como «Visitada». */
  visitas: 'visitas',
  /** Reservadas para fases futuras. */
  licitaciones: 'licitaciones',
  adjudicaciones: 'adjudicaciones',
} as const;
