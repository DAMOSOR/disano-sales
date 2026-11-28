import { useState } from 'react';
import { separarDireccion, unirDireccion } from '../direccion';
import { verificarDireccion } from '../verificarDireccion';
import type { Ubicacion } from '../tipos';

export interface DatosEmpresa {
  nombre: string;
  direccion?: string;
  cp?: string;
  municipio?: string;
  provincia?: 'Valencia' | 'Castellón';
  ubicacion?: Ubicacion;
  comprobada: boolean;
}

interface Props {
  tipo: 'constructora' | 'instaladora';
  inicial?: Partial<DatosEmpresa>;
  onGuardar: (d: DatosEmpresa) => Promise<void>;
  onCancelar?: () => void;
}

/** Alta/edición mínima: nombre, dirección en una línea, verificación y «datos comprobados». */
export function FormEmpresa({ tipo, inicial, onGuardar, onCancelar }: Props) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [linea, setLinea] = useState(unirDireccion(inicial ?? {}));
  const [ubicacion, setUbicacion] = useState<Ubicacion | undefined>(inicial?.ubicacion);
  const [comprobada, setComprobada] = useState(inicial?.comprobada ?? false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [verificando, setVerificando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cambiarLinea = (v: string) => {
    setLinea(v);
    if (ubicacion) {
      setUbicacion(undefined);
      setAviso('Has cambiado la dirección: vuelve a verificarla para que salga en el mapa.');
    }
  };

  const verificar = async () => {
    const p = separarDireccion(linea);
    setVerificando(true);
    setAviso('');
    try {
      const r = await verificarDireccion(p.direccion, p.cp, p.municipio);
      setUbicacion(r.ok ? r.ubicacion : undefined);
      setAviso(r.ok ? `✔ Dirección verificada: ${r.detalle}` : r.motivo);
    } catch {
      setAviso('No se ha podido consultar el servicio del IGN. Inténtalo más tarde.');
    } finally {
      setVerificando(false);
    }
  };

  const guardar = async () => {
    if (!nombre.trim()) {
      setError('Escribe el nombre de la empresa.');
      return;
    }
    const p = separarDireccion(linea);
    if (p.cp && !p.provincia) {
      setError('El código postal no es de Valencia (46…) ni de Castellón (12…).');
      return;
    }
    setError('');
    setGuardando(true);
    try {
      await onGuardar({ nombre, ...p, ubicacion, comprobada });
    } catch {
      setError('No se ha podido guardar. Comprueba la conexión.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form
      className="formulario-bloque"
      aria-label={`Datos de la ${tipo}`}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <div className="campo">
        <label htmlFor="empresa-nombre">
          Nombre de la {tipo} <span className="obligatorio">*</span>
        </label>
        <input id="empresa-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="organization" />
      </div>
      <div className="campo">
        <label htmlFor="empresa-direccion">Dirección</label>
        <input
          id="empresa-direccion"
          value={linea}
          onChange={(e) => cambiarLinea(e.target.value)}
          placeholder="C/ Colón 12, 46004 València"
          autoComplete="street-address"
        />
        <small className="ayuda">Calle y número, código postal y municipio.</small>
      </div>
      <div className="bloque-ubicacion">
        <p className="nota">
          En el mapa: <strong>{ubicacion ? 'sí (dirección verificada)' : 'no (sin verificar)'}</strong>
        </p>
        <button type="button" className="boton-secundario-claro" onClick={() => void verificar()} disabled={verificando || !linea.trim()}>
          {verificando ? 'Verificando…' : 'Verificar dirección'}
        </button>
        {aviso && (
          <p className="ayuda" role="status">
            {aviso}
          </p>
        )}
      </div>
      <label className="casilla">
        <input type="checkbox" checked={comprobada} onChange={(e) => setComprobada(e.target.checked)} /> Datos comprobados
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="botones-fila">
        <button type="submit" className="boton" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        {onCancelar && (
          <button type="button" className="boton-secundario-claro" onClick={onCancelar}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
