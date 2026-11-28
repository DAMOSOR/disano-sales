import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useEmpresas } from '../empresas/EmpresasContext';
import { empresasCercanas, formatearDistancia } from '../empresas/distancia';
import { tieneUbicacion, type Empresa } from '../empresas/tipos';
import { buscarEmpresas } from '../mapa/busqueda';
import { obtenerPosicion } from '../mapa/geolocalizacion';
import { FichaEmpresa } from '../mapa/FichaEmpresa';
import type { PosicionUsuario } from '../mapa/MapaLeaflet';

type Filtro = 'todas' | 'en-mapa' | 'sin-ubicacion';
const POR_PAGINA = 100;
const MAX_CERCANAS = 50;

export default function EmpresasPage() {
  const { empresas, cargando, error, actualizar, actualizadoEn, desdeCache } = useEmpresas();
  const [params, setParams] = useSearchParams();
  const [consulta, setConsulta] = useState('');
  const [filtro, setFiltro] = useState<Filtro>((params.get('filtro') as Filtro) || 'todas');
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const [seleccionada, setSeleccionada] = useState<{ empresa: Empresa; km?: number } | null>(null);
  const [posicion, setPosicion] = useState<PosicionUsuario | null>(null);
  const [modoCercanas, setModoCercanas] = useState(false);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [aviso, setAviso] = useState('');

  const buscarCercanas = async () => {
    setAviso('');
    setBuscandoGps(true);
    try {
      const p = await obtenerPosicion();
      setPosicion(p);
      setModoCercanas(true);
    } catch (e) {
      // Sin permiso o sin GPS: la app sigue funcionando con el listado normal.
      setAviso(e instanceof Error ? e.message : 'No se ha podido obtener la ubicación.');
      setModoCercanas(false);
    } finally {
      setBuscandoGps(false);
    }
  };

  // Llegada desde el mapa con «Cercanas».
  useEffect(() => {
    if (params.get('cercanas')) {
      setParams({}, { replace: true });
      void buscarCercanas();
    }
    // Solo al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtradas = useMemo(() => {
    const base =
      filtro === 'en-mapa' ? empresas.filter(tieneUbicacion) : filtro === 'sin-ubicacion' ? empresas.filter((e) => !tieneUbicacion(e)) : empresas;
    return buscarEmpresas(base, consulta);
  }, [empresas, filtro, consulta]);

  const cercanas = useMemo(
    () => (modoCercanas && posicion ? empresasCercanas(buscarEmpresas(empresas, consulta), posicion.lat, posicion.lng, MAX_CERCANAS) : []),
    [modoCercanas, posicion, empresas, consulta],
  );

  const enMapa = useMemo(() => empresas.filter(tieneUbicacion).length, [empresas]);

  return (
    <section className="pagina empresas-pagina">
      <h1>Empresas</h1>

      {cargando && <p className="nota">Cargando empresas…</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {!cargando && !error && (
        <>
          <p className="nota empresas-resumen">
            {empresas.length} empresas · {enMapa} en el mapa · {empresas.length - enMapa} sin ubicación verificada
            <br />
            {desdeCache ? 'Copia guardada' : 'Actualizado'}
            {actualizadoEn && ` el ${actualizadoEn.toLocaleDateString('es-ES')} a las ${actualizadoEn.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`}
            {' · '}
            <button type="button" className="enlace-boton" onClick={() => void actualizar()}>
              Actualizar
            </button>
          </p>

          <input
            className="campo-busqueda"
            type="search"
            placeholder="Buscar empresa o municipio"
            aria-label="Buscar en el listado"
            value={consulta}
            onChange={(e) => {
              setConsulta(e.target.value);
              setMostrar(POR_PAGINA);
            }}
          />

          <div className="empresas-acciones">
            {modoCercanas ? (
              <button type="button" className="boton" onClick={() => setModoCercanas(false)}>
                Ver listado completo
              </button>
            ) : (
              <button type="button" className="boton" onClick={() => void buscarCercanas()} disabled={buscandoGps}>
                {buscandoGps ? 'Buscando tu posición…' : '📍 Empresas cercanas'}
              </button>
            )}
          </div>

          {aviso && (
            <p className="aviso" role="alert">
              {aviso}
            </p>
          )}

          {modoCercanas ? (
            <>
              <p className="nota">Las {cercanas.length} más cercanas con ubicación verificada (distancia en línea recta):</p>
              <ul className="lista-empresas" aria-label="Empresas cercanas">
                {cercanas.map(({ empresa, km }) => (
                  <li key={empresa.id}>
                    <button type="button" onClick={() => setSeleccionada({ empresa, km })}>
                      <span className="lista-nombre">{empresa.nombre}</span>
                      <span className="lista-detalle">{empresa.municipio ?? ''}</span>
                      <span className="lista-distancia">{formatearDistancia(km)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <div className="filtros" role="group" aria-label="Filtro">
                {(
                  [
                    ['todas', 'Todas'],
                    ['en-mapa', 'En el mapa'],
                    ['sin-ubicacion', 'Sin ubicación'],
                  ] as const
                ).map(([valor, texto]) => (
                  <button
                    key={valor}
                    type="button"
                    className={`filtro ${filtro === valor ? 'filtro-activo' : ''}`}
                    aria-pressed={filtro === valor}
                    onClick={() => {
                      setFiltro(valor);
                      setMostrar(POR_PAGINA);
                    }}
                  >
                    {texto}
                  </button>
                ))}
              </div>
              <p className="nota">{filtradas.length} resultados</p>
              <ul className="lista-empresas" aria-label="Listado de empresas">
                {filtradas.slice(0, mostrar).map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => setSeleccionada({ empresa: e })}>
                      <span className="lista-nombre">{e.nombre}</span>
                      <span className="lista-detalle">
                        {e.municipio ?? ''}
                        {!tieneUbicacion(e) && <span className="etiqueta-sin-ubicacion">sin ubicación</span>}
                        {e.duplicado?.estado === 'PROBABLE' && <span className="etiqueta-dup">¿duplicada?</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {filtradas.length > mostrar && (
                <button type="button" className="boton-mas" onClick={() => setMostrar((m) => m + POR_PAGINA)}>
                  Mostrar más ({filtradas.length - mostrar} restantes)
                </button>
              )}
            </>
          )}
        </>
      )}

      {seleccionada && (
        <div className="ficha-fondo" onClick={() => setSeleccionada(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <FichaEmpresa empresa={seleccionada.empresa} km={seleccionada.km} enlaceMapa onCerrar={() => setSeleccionada(null)} />
          </div>
        </div>
      )}
    </section>
  );
}
