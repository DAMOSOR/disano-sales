import { lazy, Suspense, useState } from 'react';
import { separarDireccion, unirDireccion } from '../direccion';
import { verificarDireccion } from '../verificarDireccion';
import type { Ubicacion } from '../tipos';
import { Icono } from '../../components/Icono';
import { centroProvincia, listaCodigosPostales, provinciasActivas } from '../../espacio/espacio';
import type { NombreProvincia } from '../../espacio/zonas';

// El mapa (Leaflet) solo se descarga si se abre el selector.
const MapaSelector = lazy(() => import('./MapaSelector'));
/** El mapa se abre en la capital de la provincia; Valencia y Castellón, en la vista general de siempre. */
const centroDe = (p: '' | NombreProvincia) => (p && p !== 'Valencia' && p !== 'Castellón' ? centroProvincia(p) : undefined);
const marcadaEnMapa = (u?: Ubicacion) => Boolean(u?.origen.startsWith('Marcada'));

export interface DatosEmpresa {
  nombre: string;
  direccion?: string;
  cp?: string;
  municipio?: string;
  provincia?: NombreProvincia;
  ubicacion?: Ubicacion;
  comprobada: boolean;
}

interface Props {
  tipo: 'constructora' | 'instaladora' | 'obra';
  inicial?: Partial<DatosEmpresa>;
  onGuardar: (d: DatosEmpresa) => Promise<void>;
  onCancelar?: () => void;
}

/**
 * Alta/edición mínima de empresa u obra: nombre, dirección en una línea, provincia y verificación.
 * Empresas: además «datos comprobados». Obras: la provincia se elige (o sale del C.P.).
 */
export function FormEmpresa({ tipo, inicial, onGuardar, onCancelar }: Props) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [linea, setLinea] = useState(unirDireccion(inicial ?? {}));
  const [ubicacion, setUbicacion] = useState<Ubicacion | undefined>(inicial?.ubicacion);
  const [comprobada, setComprobada] = useState(inicial?.comprobada ?? false);
  const [eligiendoPunto, setEligiendoPunto] = useState(false);
  const [provinciaSel, setProvinciaSel] = useState<'' | NombreProvincia>(inicial?.provincia ?? '');
  const esObra = tipo === 'obra';
  const genero = esObra ? 'la obra' : `la ${tipo}`;
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [verificando, setVerificando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cambiarLinea = (v: string) => {
    setLinea(v);
    // Un punto marcado a mano en el mapa no depende del texto de la dirección.
    if (ubicacion && !marcadaEnMapa(ubicacion)) {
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
      setError(`Escribe el nombre de ${genero}.`);
      return;
    }
    const p = separarDireccion(linea);
    if (p.cp && !p.provincia) {
      setError(`El código postal no es de ${listaCodigosPostales()}.`);
      return;
    }
    if (p.provincia && provinciaSel && p.provincia !== provinciaSel) {
      setError(`El código postal es de ${p.provincia}, pero has elegido ${provinciaSel}.`);
      return;
    }
    const provincia = p.provincia ?? (provinciaSel || undefined);
    if (esObra && !provincia) {
      setError('Elige la provincia de la obra.');
      return;
    }
    setError('');
    setGuardando(true);
    try {
      await onGuardar({ nombre, ...p, provincia, ubicacion, comprobada });
    } catch {
      setError('No se ha podido guardar. Comprueba la conexión.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form
      className="formulario-bloque"
      aria-label={`Datos de ${genero}`}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <div className="campo">
        <label htmlFor="empresa-nombre">
          Nombre de {genero} <span className="obligatorio">*</span>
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
      <div className="campo">
        <label htmlFor="empresa-provincia">
          Provincia{esObra && <span className="obligatorio"> *</span>}
        </label>
        <select id="empresa-provincia" value={provinciaSel} onChange={(e) => setProvinciaSel(e.target.value as typeof provinciaSel)}>
          <option value="">{esObra ? 'Elige…' : 'Según el código postal'}</option>
          {provinciasActivas().map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>
      <div className="bloque-ubicacion">
        <p className="nota">
          En el mapa:{' '}
          <strong>
            {!ubicacion
              ? 'no (sin verificar)'
              : marcadaEnMapa(ubicacion)
                ? `sí (punto marcado: ${ubicacion.lat.toFixed(6)}, ${ubicacion.lng.toFixed(6)})`
                : 'sí (dirección verificada)'}
          </strong>
        </p>
        <div className="botones-fila">
          <button type="button" className="boton-secundario-claro" onClick={() => void verificar()} disabled={verificando || !linea.trim()}>
            {verificando ? 'Verificando…' : 'Verificar dirección'}
          </button>
          <button type="button" className="boton-secundario-claro" onClick={() => setEligiendoPunto(true)}>
            <Icono nombre="mapa" /> {ubicacion ? 'Cambiar punto en el mapa' : 'Marcar en el mapa'}
          </button>
          {marcadaEnMapa(ubicacion) && (
            <button type="button" className="enlace-boton" onClick={() => setUbicacion(undefined)}>
              Quitar punto
            </button>
          )}
        </div>
        <small className="ayuda">Si la dirección no se verifica (pasa en polígonos) o no tiene calle ni número, márcala en el mapa o, si estás allí, pulsa «Estoy aquí» dentro del mapa.</small>
        {eligiendoPunto && (
          <Suspense fallback={<p className="nota">Cargando mapa…</p>}>
            <MapaSelector
              inicial={ubicacion}
              centro={centroDe(separarDireccion(linea).provincia ?? provinciaSel)}
              onCancelar={() => setEligiendoPunto(false)}
              onElegir={(u) => {
                setUbicacion(u);
                setEligiendoPunto(false);
                setAviso(`✔ Punto guardado en el formulario: ${u.lat.toFixed(6)}, ${u.lng.toFixed(6)}. Pulsa «Guardar».`);
              }}
            />
          </Suspense>
        )}
        {aviso && (
          <p className="ayuda" role="status">
            {aviso}
          </p>
        )}
      </div>
      {!esObra && (
        <label className="casilla">
          <input type="checkbox" checked={comprobada} onChange={(e) => setComprobada(e.target.checked)} /> Datos comprobados
        </label>
      )}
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
