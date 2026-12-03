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
  const sinUbicacion = empresas.length - instaladorasMapa.length;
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

  return (
    <section className="mapa-pagina">
      <h1 className="solo-lectores">Mapa</h1>

      <div className="mapa-buscador">
        <input
          type="search"
          placeholder="Buscar empresa, obra o municipio"
          aria-label="Buscar empresa, obra o municipio"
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
        )}
      </div>

      <p className="mapa-resumen">
        {cargando ? (
          'Cargando empresas…'
        ) : error ? (
          <span className="error">{error}</span>
        ) : (
          <>
            {visibles.instaladoras.length} instaladoras · {visibles.constructoras.length} constructoras · {visibles.obras.length} obras en el mapa
            {provincia !== 'todas' && ` (${provincia})`}
            {sinUbicacion > 0 && (
              <>
                {' · '}
                <Link to="/empresas?filtro=sin-ubicacion">{sinUbicacion} sin ubicación verificada</Link>
              </>
            )}
          </>
        )}
      </p>

      <div className="filtros filtros-mapa" role="group" aria-label="Qué mostrar">
        {CAPAS.map(([valor, texto]) => (
          <button key={valor} type="button" className={`filtro ${capas.includes(valor) ? 'filtro-activo' : ''}`} aria-pressed={capas.includes(valor)} onClick={() => alternarCapa(valor)}>
            <span className={`leyenda leyenda-${valor}`} aria-hidden="true" />
            {texto}
          </button>
        ))}
      </div>

      <div className="filtros filtros-mapa" role="group" aria-label="Provincia">
        {(
          [
            ['todas', 'Las dos provincias'],
            ['Valencia', 'Valencia'],
            ['Castellón', 'Castellón'],
          ] as const
        ).map(([valor, texto]) => (
          <button key={valor} type="button" className={`filtro ${provincia === valor ? 'filtro-activo' : ''}`} aria-pressed={provincia === valor} onClick={() => elegirProvincia(valor)}>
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
          <Link className="boton-mapa" to="/ruta">
            🧭 Ruta{paradas.length > 0 && ` (${paradas.filter((p) => !p.hecha).length})`}
          </Link>
          <Link className="boton-mapa" to="/empresas?cercanas=1">
            Cercanas
          </Link>
          <button type="button" className="boton-mapa boton-mapa-principal" onClick={miUbicacion} disabled={buscandoGps}>
            {buscandoGps ? 'Buscando…' : '📍 Mi ubicación'}
          </button>
        </div>

        <div className="mapa-nuevo">
          {menuNuevo && (
            <div className="mapa-nuevo-menu" role="menu" aria-label="Dar de alta">
              <Link role="menuitem" to="/instaladoras/nueva">⚡ Instaladora</Link>
              <Link role="menuitem" to="/constructoras/nueva">🏢 Constructora</Link>
              <Link role="menuitem" to="/obras/nueva">🏗️ Obra</Link>
            </div>
          )}
          <button type="button" className="boton-nuevo" aria-expanded={menuNuevo} onClick={() => setMenuNuevo((v) => !v)}>
            {menuNuevo ? '✕ Cerrar' : '+ Nuevo'}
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

function enProvinciaFija(p: Exclude<Provincia, 'todas'>, lista: EmpresaMapa[]) {
  return lista.filter((e) => provinciaDe(e) === p);
}
