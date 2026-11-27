import { useMemo, useRef, useState } from 'react';
import MapaLeaflet, { type MapaControl, type PosicionUsuario } from '../mapa/MapaLeaflet';
import { FichaEmpresa } from '../mapa/FichaEmpresa';
import { buscarEmpresas } from '../mapa/busqueda';
import { obtenerPosicion } from '../mapa/geolocalizacion';
import { useEmpresasMapa } from '../mapa/useEmpresasMapa';
import type { EmpresaMapa } from '../mapa/tipos';

const MAX_RESULTADOS = 8;

export default function MapaPage() {
  const { empresas, sonDePrueba } = useEmpresasMapa();
  const control = useRef<MapaControl>(null);
  const [consulta, setConsulta] = useState('');
  const [seleccionada, setSeleccionada] = useState<EmpresaMapa | null>(null);
  const [posicion, setPosicion] = useState<PosicionUsuario | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [aviso, setAviso] = useState('');

  const filtradas = useMemo(() => buscarEmpresas(empresas, consulta), [empresas, consulta]);
  const hayConsulta = consulta.trim() !== '';

  const elegir = (e: EmpresaMapa) => {
    setSeleccionada(e);
    setConsulta('');
    control.current?.irAEmpresa(e);
  };

  const miUbicacion = async () => {
    setAviso('');
    setBuscandoGps(true);
    try {
      const p = await obtenerPosicion();
      setPosicion(p);
      control.current?.irAPosicion(p);
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se ha podido obtener la ubicación.');
    } finally {
      setBuscandoGps(false);
    }
  };

  return (
    <section className="mapa-pagina">
      <h1 className="solo-lectores">Mapa</h1>

      <div className="mapa-buscador">
        <input
          type="search"
          placeholder="Buscar empresa o municipio"
          aria-label="Buscar empresa o municipio"
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
          enterKeyHint="search"
        />
        {hayConsulta && (
          <ul className="mapa-resultados" aria-label="Resultados de la búsqueda">
            {filtradas.length === 0 && <li className="mapa-sin-resultados">Sin resultados</li>}
            {filtradas.slice(0, MAX_RESULTADOS).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => elegir(e)}>
                  <strong>{e.nombre}</strong>
                  {e.municipio && <span>{e.municipio}</span>}
                </button>
              </li>
            ))}
            {filtradas.length > MAX_RESULTADOS && (
              <li className="mapa-sin-resultados">
                {filtradas.length - MAX_RESULTADOS} más… afina la búsqueda
              </li>
            )}
          </ul>
        )}
      </div>

      {sonDePrueba && (
        <p className="aviso-prueba">DATOS DE PRUEBA · {empresas.length} empresas ficticias</p>
      )}

      <div className="mapa-contenedor">
        <MapaLeaflet
          empresas={empresas}
          seleccionadaId={seleccionada?.id ?? null}
          posicionUsuario={posicion}
          onSeleccionar={setSeleccionada}
          controlRef={control}
        />

        <div className="mapa-botones">
          <button type="button" className="boton-mapa" onClick={() => control.current?.verAmbitoCompleto()}>
            Valencia y Castellón
          </button>
          <button type="button" className="boton-mapa boton-mapa-principal" onClick={miUbicacion} disabled={buscandoGps}>
            {buscandoGps ? 'Buscando…' : '📍 Mi ubicación'}
          </button>
        </div>

        {aviso && (
          <p className="mapa-aviso" role="alert" onClick={() => setAviso('')}>
            {aviso}
          </p>
        )}

        {seleccionada && <FichaEmpresa empresa={seleccionada} onCerrar={() => setSeleccionada(null)} />}
      </div>
    </section>
  );
}
