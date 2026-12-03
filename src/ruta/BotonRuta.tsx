import { useRuta, type Parada } from './ruta';

/** «🧭 Añadir a la ruta» en el mapa y en las fichas. Solo si hay coordenadas. */
export function BotonRuta({ parada, clase = 'boton-secundario-claro' }: { parada: Parada; clase?: string }) {
  const { esta, alternar, paradas } = useRuta();
  const dentro = esta(parada);
  return (
    <button type="button" className={`${clase} ${dentro ? 'boton-en-ruta' : ''}`} aria-pressed={dentro} onClick={() => alternar(parada)}>
      {dentro ? `✓ En la ruta (${paradas.length}) · quitar` : '🧭 Añadir a la ruta'}
    </button>
  );
}
