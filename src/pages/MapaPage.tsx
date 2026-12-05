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
import { provinciaDe, type Provincia } from '../mapa/provincia';
import { useRuta } from '../ruta/ruta';
import { Icono } from '../components/Icono';

const MAX_RESULTADOS = 8;
type Capa = 'instaladoras' | 'constructoras' | 'obras';
const CAPAS: Array<[Capa, string]> = [
  ['instaladoras', 'Instaladoras'],
  ['constructoras', 'Constructoras'],
  ['obras', 'Obras'],
];
const PARAM: Record<Capa, string> = { instaladoras: 'empresa', constructoras: 'constructora', obras: 'obra' };

export default function MapaPage() {
  const { empresas, cargando, error } = useEmpresas();
  const comercial = useComercialOpcional();
  // Capas visibles: se pueden combinar.
  const [capas, setCapas] = useState<Capa[]>(['instaladoras', 'constructoras', 'obras']);
  const [provincia, setProvincia] = useState<Provincia>('todas');
  const [menuNuevo, setMenuNuevo] = useState(false);
  const [verFiltros, setVerFiltros] = useState(false);
  // Solo lo que tiene coordenadas verificadas va al mapa.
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
          lat: c.ubicacion!.lat,
          lng: c.ubicacion!.lng,
          vip: c.vip,
          tipo: 'constructora' as const,
        })),
    [comercial?.constructoras],
  );
  const obrasMapa = useMemo<EmpresaMapa[]>(
    () =>
      (comercial?.obras ?? [])
        .filter((o) => o.ubicacion)
        .map((o) => ({
          id: o.id,
          nombre: o.nombre,
          direccion: o.direccion,
          cp: o.cp,
          municipio: o.municipio,
          provincia: o.provincia,
          lat: o.ubicacion!.lat,
          lng: o.ubicacion!.lng,
          tipo: 'obra' as const,
        })),
    [comercial?.obras],
  );
  const listas: Record<Capa, EmpresaMapa[]> = { instaladoras: instaladorasMapa, constructoras: constructorasMapa, obras: obrasMapa };
  const enProvincia = (lista: EmpresaMapa[]) => (provincia === 'todas' ? lista : lista.filter((e) => provinciaDe(e) === provincia));
  const visibles: Record<Capa, EmpresaMapa[]> = {
    instaladoras: enProvincia(instaladorasMapa),
    constructoras: enProvincia(constructorasMapa),
    obras: enProvincia(obrasMapa),
  };
  const empresasMapa = useMemo(
    () => capas.flatMap((c) => visibles[c]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [capas, provincia, instaladorasMapa, constructorasMapa, obrasMapa],
  );
  const alternarCapa = (c: Capa) => setCapas((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]));
  const sinUbicacion = useMemo(
    () => empresas.filter((e) => !tieneUbicacion(e) && (provincia === 'todas' || provinciaDe(e) === provincia)).length,
    [empresas, provincia],
  );
  const control = useRef<MapaControl>(null);
  const [params, setParams] = useSearchParams();
  const [consulta, setConsulta] = useState('');
  const [seleccionada, setSeleccionada] = useState<EmpresaMapa | null>(null);
  const [posicion, setPosicion] = useState<PosicionUsuario | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [aviso, setAviso] = useState('');
  const { paradas } = useRuta();

  const filtradas = useMemo(() => buscarEmpresas(empresasMapa, consulta), [empresasMapa, consulta]);
  const hayConsulta = consulta.trim() !== '';

  const elegir = (e: EmpresaMapa) => {
    setSeleccionada(e);
    setConsulta('');
    control.current?.irAEmpresa(e);
  };

  // Llegada desde una ficha: /mapa?empresa=<id>, ?constructora=<id> u ?obra=<id>
  const capaParam = (Object.keys(PARAM) as Capa[]).find((c) => params.has(PARAM[c]));
  const idParam = capaParam ? params.get(PARAM[capaParam]) : null;
  useEffect(() => {
    if (!idParam || !capaParam) return;
    const lista = listas[capaParam];
    if (lista.length === 0) return;
    const e = lista.find((x) => x.id === idParam);
    if (e) {
      // Si los filtros la ocultaban, se muestran su capa y su provincia.
      if (!capas.includes(capaParam)) {
        setCapas((xs) => [...xs, capaParam]);
        return;
      }
      if (provincia !== 'todas' && provinciaDe(e) !== provincia) {
        setProvincia('todas');
        return;
      }
      setSeleccionada(e);
      control.current?.irAEmpresa(e);
    }
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idParam, capaParam, instaladorasMapa, constructorasMapa, obrasMapa, capas, provincia, setParams]);

  const elegirProvincia = (p: Provincia) => {
    setProvincia(p);
    setSeleccionada(null);
    if (p === 'todas') control.current?.verAmbitoCompleto();
    else control.current?.encuadrar(enProvinciaFija(p, [...instaladorasMapa, ...constructorasMapa, ...obrasMapa]));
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

  const kmSeleccionada =
    seleccionada && posicion ? distanciaKm(posicion.lat, posicion.lng, seleccionada.lat, seleccionada.lng) : undefined;

  // Filtros distintos de «todo»: se avisa con un número en el botón para no olvidarlos.
  const filtrosActivos = (capas.length < CAPAS.length ? 1 : 0) + (provincia !== 'todas' ? 1 : 0);
  const pendientesRuta = paradas.filter((p) => !p.hecha).length;
  const verBotones = !seleccionada && !verFiltros;

  return (
    <section className="mapa-pagina">
      <h1 className="solo-lectores">Mapa</h1>

      <div className="mapa-contenedor">
        <MapaLeaflet
          empresas={empresasMapa}
          seleccionadaId={seleccionada?.id ?? null}
          posicionUsuario={posicion}
          onSeleccionar={setSeleccionada}
          controlRef={control}
        />

        <div className="mapa-barra">
          <div className="mapa-barra-fila">
            <input
              type="search"
              className="mapa-buscar"
              placeholder="Buscar empresa, obra o municipio"
              aria-label="Buscar empresa, obra o municipio"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              enterKeyHint="search"
            />
            <button
              type="button"
              className="boton-redondo"
              aria-label={filtrosActivos ? `Filtros (${filtrosActivos} ${filtrosActivos === 1 ? 'activo' : 'activos'})` : 'Filtros'}
              aria-expanded={verFiltros}
              onClick={() => {
                setVerFiltros((v) => !v);
                setMenuNuevo(false);
              }}
            >
              <IconoFiltros />
              {filtrosActivos > 0 && <span className="insignia insignia-azul">{filtrosActivos}</span>}
            </button>
          </div>
          {hayConsulta ? (
            <ul className="mapa-resultados" aria-label="Resultados de la búsqueda">
              {filtradas.length === 0 && <li className="mapa-sin-resultados">Sin resultados en el mapa</li>}
              {filtradas.slice(0, MAX_RESULTADOS).map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => elegir(e)}>
                    <strong>{e.nombre}</strong>
                    <span>{[e.tipo === 'obra' ? 'Obra' : e.tipo === 'constructora' ? 'Constructora' : 'Instaladora', e.municipio].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
              {filtradas.length > MAX_RESULTADOS && (
                <li className="mapa-sin-resultados">
                  {filtradas.length - MAX_RESULTADOS} más… afina la búsqueda
                </li>
              )}
            </ul>
          ) : (
            <p className="mapa-chip">
              {cargando ? 'Cargando…' : error ? <span className="error">{error}</span> : `${empresasMapa.length} en el mapa${provincia !== 'todas' ? ` · ${provincia}` : ''}`}
            </p>
          )}
        </div>

        {verBotones && (
          <div className="mapa-botones">
            <Link className="accion-mapa" to="/ruta" aria-label={`Ruta del día: ${pendientesRuta} paradas`}>
              <span className="boton-redondo">
                <Icono nombre="ruta" tamano={24} />{pendientesRuta > 0 && <span className="insignia">{pendientesRuta}</span>}
              </span>
              <small>Ruta</small>
            </Link>
            <Link className="accion-mapa" to="/empresas?cercanas=1" aria-label="Empresas cercanas">
              <span className="boton-redondo"><Icono nombre="cercanas" tamano={24} /></span>
              <small>Cercanas</small>
            </Link>
            <button
              type="button"
              className="boton-redondo boton-redondo-grande boton-redondo-principal"
              aria-label={buscandoGps ? 'Buscando tu ubicación' : 'Mi ubicación'}
              onClick={miUbicacion}
              disabled={buscandoGps}
            >
              {buscandoGps ? '…' : <IconoGps />}
            </button>
          </div>
        )}

        {verBotones && (
          <div className="mapa-nuevo">
            {menuNuevo && (
              <div className="mapa-nuevo-menu" role="menu" aria-label="Dar de alta">
                <Link role="menuitem" to="/instaladoras/nueva"><Icono nombre="instaladora" cuadro /> Instaladora</Link>
                <Link role="menuitem" to="/constructoras/nueva"><Icono nombre="constructora" cuadro /> Constructora</Link>
                <Link role="menuitem" to="/obras/nueva"><Icono nombre="obra" cuadro /> Obra</Link>
              </div>
            )}
            <button
              type="button"
              className="boton-redondo boton-redondo-grande"
              aria-label={menuNuevo ? 'Cerrar' : 'Dar de alta'}
              aria-expanded={menuNuevo}
              onClick={() => setMenuNuevo((v) => !v)}
            >
              {menuNuevo ? <Icono nombre="cerrar" tamano={24} /> : '+'}
            </button>
          </div>
        )}

        {verFiltros && (
          <div className="hoja-fondo" onClick={() => setVerFiltros(false)}>
            <section className="hoja-filtros" role="dialog" aria-label="Filtros del mapa" onClick={(e) => e.stopPropagation()}>
              <h2>Qué mostrar</h2>
              <div className="filtros" role="group" aria-label="Qué mostrar">
                {CAPAS.map(([valor, texto]) => (
                  <button key={valor} type="button" className={`filtro ${capas.includes(valor) ? 'filtro-activo' : ''}`} aria-pressed={capas.includes(valor)} onClick={() => alternarCapa(valor)}>
                    <span className={`leyenda leyenda-${valor}`} aria-hidden="true" />
                    {texto}
                  </button>
                ))}
              </div>
              <h2>Provincia</h2>
              <div className="filtros" role="group" aria-label="Provincia">
                {(
                  [
                    ['todas', 'Todas'],
                    ['Valencia', 'Valencia'],
                    ['Castellón', 'Castellón'],
                    ['Albacete', 'Albacete'],
                  ] as const
                ).map(([valor, texto]) => (
                  <button key={valor} type="button" className={`filtro ${provincia === valor ? 'filtro-activo' : ''}`} aria-pressed={provincia === valor} onClick={() => elegirProvincia(valor)}>
                    {texto}
                  </button>
                ))}
              </div>
              {!cargando && !error && (
                <p>
                  {visibles.instaladoras.length} instaladoras · {visibles.constructoras.length} constructoras · {visibles.obras.length} obras en el mapa
                  {provincia !== 'todas' && ` (${provincia})`}
                  {sinUbicacion > 0 && (
                    <>
                      {' · '}
                      <Link to={`/empresas?filtro=sin-ubicacion${provincia !== 'todas' ? `&provincia=${encodeURIComponent(provincia)}` : ''}`}>{sinUbicacion} sin ubicación verificada</Link>
                    </>
                  )}
                </p>
              )}
              <button type="button" className="boton" onClick={() => setVerFiltros(false)}>
                Ver mapa
              </button>
            </section>
          </div>
        )}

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

function enProvinciaFija(p: Exclude<Provincia, 'todas'>, lista: EmpresaMapa[]) {
  return lista.filter((e) => provinciaDe(e) === p);
}

/** Icono de ajustes (tres deslizadores). */
function IconoFiltros() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </svg>
  );
}

/** Icono de «mi ubicación» (punto de mira). */
function IconoGps() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle cx="12" cy="12" r="8" />
    </svg>
  );
}
