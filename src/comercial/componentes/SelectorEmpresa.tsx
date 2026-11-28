import { useMemo, useState } from 'react';
import { buscarEmpresas } from '../../mapa/busqueda';

export interface OpcionEmpresa {
  id: string;
  nombre: string;
  municipio?: string;
}

interface Props {
  etiqueta: string;
  opciones: OpcionEmpresa[];
  seleccionados: string[];
  onCambio: (ids: string[]) => void;
  multiple?: boolean;
  error?: string;
  obligatorio?: boolean;
}

const MAX = 8;

/** Buscador para elegir una o varias empresas de una lista grande (p. ej. las 1.110 instaladoras). */
export function SelectorEmpresa({ etiqueta, opciones, seleccionados, onCambio, multiple, error, obligatorio }: Props) {
  const [consulta, setConsulta] = useState('');
  const porId = useMemo(() => new Map(opciones.map((o) => [o.id, o])), [opciones]);
  const resultados = useMemo(
    () => (consulta.trim().length < 2 ? [] : buscarEmpresas(opciones, consulta).filter((o) => !seleccionados.includes(o.id)).slice(0, MAX)),
    [opciones, consulta, seleccionados],
  );
  const elegir = (id: string) => {
    onCambio(multiple ? [...seleccionados, id] : [id]);
    setConsulta('');
  };
  const id = `selector-${etiqueta.replace(/\W+/g, '-').toLowerCase()}`;

  return (
    <div className="campo selector">
      <label htmlFor={id}>
        {etiqueta}
        {obligatorio && <span className="obligatorio"> *</span>}
      </label>
      {seleccionados.length > 0 && (
        <ul className="seleccionados" aria-label={`${etiqueta}: seleccionadas`}>
          {seleccionados.map((s) => (
            <li key={s}>
              <span>
                {porId.get(s)?.nombre ?? s}
                {porId.get(s)?.municipio && <small> · {porId.get(s)!.municipio}</small>}
              </span>
              <button type="button" aria-label={`Quitar ${porId.get(s)?.nombre ?? s}`} onClick={() => onCambio(seleccionados.filter((x) => x !== s))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {(multiple || seleccionados.length === 0) && (
        <input id={id} type="search" placeholder="Escribe nombre o municipio…" value={consulta} onChange={(e) => setConsulta(e.target.value)} autoComplete="off" />
      )}
      {resultados.length > 0 && (
        <ul className="selector-resultados" aria-label={`Resultados para ${etiqueta}`}>
          {resultados.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => elegir(o.id)}>
                <strong>{o.nombre}</strong>
                {o.municipio && <span>{o.municipio}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {consulta.trim().length >= 2 && resultados.length === 0 && <small className="ayuda">Sin resultados</small>}
      {error && <small className="error">{error}</small>}
    </div>
  );
}
