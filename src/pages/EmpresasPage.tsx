import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useEmpresas } from '../empresas/EmpresasContext';
import { empresasCercanas, formatearDistancia } from '../empresas/distancia';
import { tieneUbicacion } from '../empresas/tipos';
import { buscarEmpresas } from '../mapa/busqueda';
import { provinciaDe, type Provincia } from '../mapa/provincia';
import { provinciasActivas } from '../espacio/espacio';
import { obtenerPosicion } from '../mapa/geolocalizacion';
import type { PosicionUsuario } from '../mapa/MapaLeaflet';
import { Icono } from '../components/Icono';

type Filtro = 'todas' | 'en-mapa' | 'sin-ubicacion';
const provinciasFiltro = (): readonly Provincia[] => ['todas', ...provinciasActivas()];
const provinciaInicial = (p: string | null): Provincia => (provinciasFiltro().includes(p as Provincia) ? (p as Provincia) : 'todas');
const POR_PAGINA = 100;
const MAX_CERCANAS = 50;

export default function EmpresasPage() {
  const { empresas, cargando, error, actualizar, actualizadoEn, desdeCache } = useEmpresas();
  const [params, setParams] = useSearchParams();
  const [consulta, setConsulta] = useState('');
  const [filtro, setFiltro] = useState<Filtro>((params.get('filtro') as Filtro) || 'todas');
  const [provincia, setProvincia] = useState<Provincia>(provinciaInicial(params.get('provincia')));
  // Los filtros quedan en la dirección: al volver desde una ficha siguen puestos.
  const recordarFiltros = (f: Filtro, p: Provincia) => {
    const q: Record<string, string> = {};
    if (f !== 'todas') q.filtro = f;
    if (p !== 'todas') q.provincia = p;
    setParams(q, { replace: true });
  };
  const [mostrar, setMostrar] = useState(POR_PAGINA);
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
    const deProvincia = provincia === 'todas' ? empresas : empresas.filter((e) => provinciaDe(e) === provincia);
    const base =
      filtro === 'en-mapa' ? deProvincia.filter(tieneUbicacion) : filtro === 'sin-ubicacion' ? deProvincia.filter((e) => !tieneUbicacion(e)) : deProvincia;
    return buscarEmpresas(base, consulta);
  }, [empresas, filtro, provincia, consulta]);

  const cercanas = useMemo(
    () => (modoCercanas && posicion ? empresasCercanas(buscarEmpresas(empresas, consulta), posicion.lat, posicion.lng, MAX_CERCANAS) : []),
    [modoCercanas, posicion, empresas, consulta],
  );

  const enMapa = useMemo(() => empresas.filter(tieneUbicacion).length, [empresas]);

  return (
    <section className="pagina empresas-pagina">
      <h1>Instaladoras</h1>
      <Link className="boton boton-enlace" to="/instaladoras/nueva">
        + Nueva instaladora
      </Link>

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
            placeholder="Buscar instaladora o municipio"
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
                {buscandoGps ? 'Buscando tu posición…' : <><Icono nombre="cercanas" /> Instaladoras cercanas</>}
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
              <ul className="lista-empresas" aria-label="Instaladoras cercanas">
                {cercanas.map(({ empresa, km }) => (
                  <li key={empresa.id}>
                    <Link className="fila-lista" to={`/instaladoras/${empresa.id}`}>
                      <span className="lista-nombre">{empresa.nombre}</span>
                      <span className="lista-detalle">{empresa.municipio ?? ''}</span>
                      <span className="lista-distancia">{formatearDistancia(km)}</span>
                    </Link>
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
                      recordarFiltros(valor, provincia);
                      setMostrar(POR_PAGINA);
                    }}
                  >
                    {texto}
                  </button>
                ))}
              </div>
              <div className="filtros" role="group" aria-label="Provincia">
                {provinciasFiltro().map((valor) => (
                  <button
                    key={valor}
                    type="button"
                    className={`filtro ${provincia === valor ? 'filtro-activo' : ''}`}
                    aria-pressed={provincia === valor}
                    onClick={() => {
                      setProvincia(valor);
                      recordarFiltros(filtro, valor);
                      setMostrar(POR_PAGINA);
                    }}
                  >
                    {valor === 'todas' ? 'Todas las provincias' : valor}
                  </button>
                ))}
              </div>
              <p className="nota">{filtradas.length} resultados</p>
              <ul className="lista-empresas" aria-label="Listado de empresas">
                {filtradas.slice(0, mostrar).map((e) => (
                  <li key={e.id}>
                    <Link className="fila-lista" to={`/instaladoras/${e.id}`}>
                      <span className="lista-nombre">{e.nombre}</span>
                      <span className="lista-detalle">
                        {e.municipio ?? e.provincia ?? ''}
                        {!tieneUbicacion(e) && <span className="etiqueta-sin-ubicacion">sin ubicación</span>}
                        {e.duplicado?.estado === 'PROBABLE' && <span className="etiqueta-dup">¿duplicada?</span>}
                      </span>
                    </Link>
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

    </section>
  );
}
