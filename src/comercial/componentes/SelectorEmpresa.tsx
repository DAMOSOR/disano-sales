import { useMemo, useState } from 'react';
import { buscarEmpresas } from '../../mapa/busqueda';
import { provinciaDe } from '../../mapa/provincia';

export interface OpcionEmpresa {
  id: string;
  nombre: string;
  municipio?: string;
  cp?: string;
  provincia?: string;
}

/** "Onda (Castellón)": municipio y provincia, para distinguir empresas de las dos provincias. */
const lugar = (o: OpcionEmpresa) => {
  const p = provinciaDe(o);
  return [o.municipio, p && `(${p})`].filter(Boolean).join(' ');
};

interface Props {
  etiqueta: string;
  opciones: OpcionEmpresa[];
  seleccionados: string[];
  onCambio: (ids: string[]) => void;
  multiple?: boolean;
  error?: string;
  obligatorio?: boolean;
}

const MAX = 10;

/** Buscador para elegir una o varias empresas de una lista grande (p. ej. las 1.110 instaladoras). */
export function SelectorEmpresa({ etiqueta, opciones, seleccionados, onCambio, multiple, error, obligatorio }: Props) {
  const [consulta, setConsulta] = useState('');
  const porId = useMemo(() => new Map(opciones.map((o) => [o.id, o])), [opciones]);
  const encontrados = useMemo(
    () => (consulta.trim().length < 2 ? [] : buscarEmpresas(opciones, consulta).filter((o) => !seleccionados.includes(o.id))),
    [opciones, consulta, seleccionados],
  );
  const resultados = encontrados.slice(0, MAX);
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
                {porId.get(s) && lugar(porId.get(s)!) && <small> · {lugar(porId.get(s)!)}</small>}
              </span>
              <button type="button" aria-label={`Quitar ${porId.get(s)?.nombre ?? s}`} onClick={() => onCambio(seleccionados.filter((x) => x !== s))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {(multiple || seleccionados.length === 0) && (
        <input id={id} type="search" placeholder="Nombre, municipio o provincia…" value={consulta} onChange={(e) => setConsulta(e.target.value)} autoComplete="off" />
      )}
      {resultados.length > 0 && (
        <ul className="selector-resultados" aria-label={`Resultados para ${etiqueta}`}>
          {resultados.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => elegir(o.id)}>
                <strong>{o.nombre}</strong>
                {lugar(o) && <span>{lugar(o)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {encontrados.length > MAX && <small className="ayuda">Hay {encontrados.length - MAX} más: escribe más letras del nombre o el municipio.</small>}
      {consulta.trim().length >= 2 && resultados.length === 0 && <small className="ayuda">Sin resultados</small>}
      {error && <small className="error">{error}</small>}
    </div>
  );
}
