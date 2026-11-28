import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import MapaLeaflet, { type MapaControl, type PosicionUsuario } from '../mapa/MapaLeaflet';
import { FichaEmpresa } from '../mapa/FichaEmpresa';
import { buscarEmpresas } from '../mapa/busqueda';
import { obtenerPosicion } from '../mapa/geolocalizacion';
import { useEmpresas } from '../empresas/EmpresasContext';
import { distanciaKm } from '../empresas/distancia';
import { tieneUbicacion } from '../empresas/tipos';
import type { EmpresaMapa } from '../mapa/tipos';

const MAX_RESULTADOS = 8;

export default function MapaPage() {
  const { empresas, cargando, error } = useEmpresas();
  // Solo empresas con coordenadas verificadas van al mapa.
  const empresasMapa = useMemo(() => empresas.filter(tieneUbicacion), [empresas]);
  const sinUbicacion = empresas.length - empresasMapa.length;
  const control = useRef<MapaControl>(null);
  const [params, setParams] = useSearchParams();
  const [consulta, setConsulta] = useState('');
  const [seleccionada, setSeleccionada] = useState<EmpresaMapa | null>(null);
  const [posicion, setPosicion] = useState<PosicionUsuario | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [aviso, setAviso] = useState('');

  const filtradas = useMemo(() => buscarEmpresas(empresasMapa, consulta), [empresasMapa, consulta]);
  const hayConsulta = consulta.trim() !== '';

  const elegir = (e: EmpresaMapa) => {
    setSeleccionada(e);
    setConsulta('');
    control.current?.irAEmpresa(e);
  };

  // Llegada desde el listado: /mapa?empresa=<id>
  const idParam = params.get('empresa');
  useEffect(() => {
    if (!idParam || empresasMapa.length === 0) return;
    const e = empresasMapa.find((x) => x.id === idParam);
    if (e) {
      setSeleccionada(e);
      control.current?.irAEmpresa(e);
    }
    setParams({}, { replace: true });
  }, [idParam, empresasMapa, setParams]);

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

  const kmSeleccionada =
    seleccionada && posicion ? distanciaKm(posicion.lat, posicion.lng, seleccionada.lat, seleccionada.lng) : undefined;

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
            {filtradas.length === 0 && <li className="mapa-sin-resultados">Sin resultados en el mapa</li>}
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

      <p className="mapa-resumen">
        {cargando ? (
          'Cargando empresas…'
        ) : error ? (
          <span className="error">{error}</span>
        ) : (
          <>
            {empresasMapa.length} empresas en el mapa
            {sinUbicacion > 0 && (
              <>
                {' · '}
                <Link to="/empresas?filtro=sin-ubicacion">{sinUbicacion} sin ubicación verificada</Link>
              </>
            )}
          </>
        )}
      </p>

      <div className="mapa-contenedor">
        <MapaLeaflet
          empresas={empresasMapa}
          seleccionadaId={seleccionada?.id ?? null}
          posicionUsuario={posicion}
          onSeleccionar={setSeleccionada}
          controlRef={control}
        />

        <div className="mapa-botones">
          <button type="button" className="boton-mapa" onClick={() => control.current?.verAmbitoCompleto()}>
            Valencia y Castellón
          </button>
          <Link className="boton-mapa" to="/empresas?cercanas=1">
            Cercanas
          </Link>
          <button type="button" className="boton-mapa boton-mapa-principal" onClick={miUbicacion} disabled={buscandoGps}>
            {buscandoGps ? 'Buscando…' : '📍 Mi ubicación'}
          </button>
        </div>

        {aviso && (
          <p className="mapa-aviso" role="alert" onClick={() => setAviso('')}>
            {aviso}
          </p>
        )}

        {seleccionada && <FichaEmpresa empresa={seleccionada} km={kmSeleccionada} onCerrar={() => setSeleccionada(null)} />}
      </div>
    </section>
  );
}
