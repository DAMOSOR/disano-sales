import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import MapaLeaflet, { type MapaControl, type PosicionUsuario } from '../mapa/MapaLeaflet';
import { FichaEmpresa } from '../mapa/FichaEmpresa';
import { buscarEmpresas } from '../mapa/busqueda';
import { obtenerPosicion } from '../mapa/geolocalizacion';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercialOpcional } from '../comercial/ComercialContext';
import { distanciaKm } from '../empresas/distancia';
import { tieneUbicacion } from '../empresas/tipos';
import type { EmpresaMapa } from '../mapa/tipos';

const MAX_RESULTADOS = 8;
type Capa = 'instaladoras' | 'constructoras' | 'ambas';

export default function MapaPage() {
  const { empresas, cargando, error } = useEmpresas();
  const comercial = useComercialOpcional();
  const [capa, setCapa] = useState<Capa>('ambas');
  // Solo empresas con coordenadas verificadas van al mapa.
  const instaladorasMapa = useMemo(() => empresas.filter(tieneUbicacion), [empresas]);
  const constructorasMapa = useMemo<EmpresaMapa[]>(
    () =>
      (comercial?.constructoras ?? [])
        .filter((c) => c.ubicacion)
        .map((c) => ({
          id: c.id,
          nombre: c.nombre,
          direccion: c.direccion,
          cp: c.cp,
          municipio: c.municipio,
          provincia: c.provincia,
          telefono: c.telefono,
          email: c.email,
          web: c.web,
          fuente: c.fuente,
          lat: c.ubicacion!.lat,
          lng: c.ubicacion!.lng,
          tipo: 'constructora' as const,
        })),
    [comercial?.constructoras],
  );
  const empresasMapa = useMemo(
    () => (capa === 'instaladoras' ? instaladorasMapa : capa === 'constructoras' ? constructorasMapa : [...instaladorasMapa, ...constructorasMapa]),
    [capa, instaladorasMapa, constructorasMapa],
  );
  const sinUbicacion = empresas.length - instaladorasMapa.length;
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

  // Llegada desde una ficha: /mapa?empresa=<id> o /mapa?constructora=<id>
  const idParam = params.get('empresa') ?? params.get('constructora');
  const esConstructora = params.has('constructora');
  useEffect(() => {
    if (!idParam) return;
    const lista = esConstructora ? constructorasMapa : instaladorasMapa;
    if (lista.length === 0) return;
    const e = lista.find((x) => x.id === idParam);
    if (e) {
      // Si el filtro la ocultaba, se muestra su capa.
      if (capa !== 'ambas' && capa !== (esConstructora ? 'constructoras' : 'instaladoras')) {
        setCapa('ambas');
        return;
      }
      setSeleccionada(e);
      control.current?.irAEmpresa(e);
    }
    setParams({}, { replace: true });
  }, [idParam, esConstructora, constructorasMapa, instaladorasMapa, capa, setParams]);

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
            {instaladorasMapa.length} instaladoras · {constructorasMapa.length} constructoras en el mapa
            {sinUbicacion > 0 && (
              <>
                {' · '}
                <Link to="/empresas?filtro=sin-ubicacion">{sinUbicacion} sin ubicación verificada</Link>
              </>
            )}
          </>
        )}
      </p>

      <div className="filtros filtros-mapa" role="group" aria-label="Qué empresas mostrar">
        {(
          [
            ['instaladoras', 'Instaladoras'],
            ['constructoras', 'Constructoras'],
            ['ambas', 'Ambas'],
          ] as const
        ).map(([valor, texto]) => (
          <button key={valor} type="button" className={`filtro ${capa === valor ? 'filtro-activo' : ''}`} aria-pressed={capa === valor} onClick={() => setCapa(valor)}>
            {valor === 'instaladoras' && <span className="leyenda leyenda-instaladora" aria-hidden="true" />}
            {valor === 'constructoras' && <span className="leyenda leyenda-constructora" aria-hidden="true" />}
            {texto}
          </button>
        ))}
      </div>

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
