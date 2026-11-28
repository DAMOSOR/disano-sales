import type { Errores } from '../validacion';

export interface Campo {
  nombre: string;
  etiqueta: string;
  tipo?: 'texto' | 'textarea' | 'select' | 'fecha' | 'numero' | 'email' | 'tel' | 'url';
  opciones?: readonly string[];
  obligatorio?: boolean;
  ayuda?: string;
  /** Para select: texto de la opción vacía. Si no se indica, no hay opción vacía. */
  opcionVacia?: string;
}

interface Props {
  campos: Campo[];
  valores: Record<string, string>;
  errores: Errores;
  onCambio: (nombre: string, valor: string) => void;
}

/** Formulario sencillo con campos grandes, pensado para el móvil. */
export function CamposFormulario({ campos, valores, errores, onCambio }: Props) {
  return (
    <>
      {campos.map((c) => {
        const id = `campo-${c.nombre}`;
        const valor = valores[c.nombre] ?? '';
        const comunes = {
          id,
          name: c.nombre,
          value: valor,
          'aria-invalid': Boolean(errores[c.nombre]),
          'aria-describedby': errores[c.nombre] ? `${id}-error` : undefined,
        };
        return (
          <div className="campo" key={c.nombre}>
            <label htmlFor={id}>
              {c.etiqueta}
              {c.obligatorio && <span className="obligatorio"> *</span>}
            </label>
            {c.tipo === 'textarea' ? (
              <textarea {...comunes} rows={3} onChange={(e) => onCambio(c.nombre, e.target.value)} />
            ) : c.tipo === 'select' ? (
              <select {...comunes} onChange={(e) => onCambio(c.nombre, e.target.value)}>
                {c.opcionVacia !== undefined && <option value="">{c.opcionVacia}</option>}
                {c.opciones?.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                {...comunes}
                type={c.tipo === 'fecha' ? 'date' : c.tipo === 'numero' ? 'number' : c.tipo === 'email' ? 'email' : c.tipo === 'tel' ? 'tel' : c.tipo === 'url' ? 'url' : 'text'}
                inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
                min={c.tipo === 'numero' ? 0 : undefined}
                onChange={(e) => onCambio(c.nombre, e.target.value)}
              />
            )}
            {c.ayuda && <small className="ayuda">{c.ayuda}</small>}
            {errores[c.nombre] && (
              <small className="error" id={`${id}-error`}>
                {errores[c.nombre]}
              </small>
            )}
          </div>
        );
      })}
    </>
  );
}

/** Convierte un objeto a valores de formulario (texto). */
export function aValores(o: object): Record<string, string> {
  return Object.fromEntries(
    Object.entries(o)
      .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
      .map(([k, v]) => [k, String(v)]),
  );
}

/** Lee un número opcional de un valor de formulario ("" = sin valor). */
export function numeroOpcional(v: string | undefined): number | undefined {
  if (v === undefined || v.trim() === '') return undefined;
  return Number(v.replace(',', '.'));
}
