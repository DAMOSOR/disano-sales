import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useComercial } from '../comercial/ComercialContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { tieneUbicacion } from '../empresas/tipos';
import { distanciaKm, formatearDistancia } from '../empresas/distancia';
import { obtenerPosicion } from '../mapa/geolocalizacion';
import { enlaceComoLlegar } from '../mapa/busqueda';
import { SelectorEmpresa } from '../comercial/componentes/SelectorEmpresa';
import { SugerirRuta } from '../ruta/SugerirRuta';
import { useEmpresasDeObra } from '../ruta/empresasDeObra';
import { claveParada, enlacesGoogleMaps, kmTotales, ordenarPorCercania, PARADAS_POR_TRAMO, useRuta, type Parada } from '../ruta/ruta';
import { Icono } from '../components/Icono';
import { CoronaNumero, MarcaVip } from '../ruta/MarcaVip';
import { anularVisita, registrarVisita } from '../ruta/visitas';

const RUTA = { obra: '/obras', constructora: '/constructoras', instaladora: '/instaladoras' } as const;
const TIPO = { obra: 'Obra', constructora: 'Constructora', instaladora: 'Instaladora' } as const;

/** Ruta del día: paradas en orden, ordenadas por cercanía y abiertas en Google Maps. */
export default function RutaPage() {
  const { paradas, cambiar, alternar } = useRuta();
  const { obras, constructoras } = useComercial();
  const { empresas } = useEmpresas();
  const empresasDeObra = useEmpresasDeObra();
  const [salida, setSalida] = useState<{ lat: number; lng: number } | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [aviso, setAviso] = useState('');
  const [confirmarVaciar, setConfirmarVaciar] = useState(false);

  // Todo lo que tiene coordenadas se puede añadir como parada.
  const candidatas = useMemo<Parada[]>(
    () => [
      ...obras.filter((o) => o.ubicacion).map((o) => ({ id: o.id, tipo: 'obra' as const, nombre: o.nombre, municipio: o.municipio, lat: o.ubicacion!.lat, lng: o.ubicacion!.lng })),
      ...constructoras.filter((c) => c.ubicacion).map((c) => ({ id: c.id, tipo: 'constructora' as const, nombre: c.nombre, municipio: c.municipio, vip: c.vip === true, lat: c.ubicacion!.lat, lng: c.ubicacion!.lng })),
      ...empresas.filter(tieneUbicacion).map((e) => ({ id: e.id, tipo: 'instaladora' as const, nombre: e.nombre, municipio: e.municipio, vip: e.vip === true, lat: e.lat, lng: e.lng })),
    ],
    [obras, constructoras, empresas],
  );
  const enRuta = new Set(paradas.map(claveParada));
  const vipActual = useMemo(() => new Set(candidatas.filter((c) => c.vip).map(claveParada)), [candidatas]);
  const opciones = useMemo(
    () =>
      candidatas
        .filter((p) => !enRuta.has(claveParada(p)))
        .map((p) => ({ id: claveParada(p), nombre: p.nombre, municipio: [TIPO[p.tipo], p.municipio].filter(Boolean).join(' · ') })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidatas, paradas],
  );

  const ordenar = async () => {
    setAviso('');
    setBuscandoGps(true);
    try {
      const p = await obtenerPosicion();
      setSalida(p);
      cambiar(ordenarPorCercania(paradas, p));
    } catch (e) {
      setAviso(`${e instanceof Error ? e.message : 'No se ha podido obtener tu ubicación.'} Se ordena desde la primera parada.`);
      if (paradas.length) cambiar(ordenarPorCercania(paradas, paradas.find((x) => !x.hecha) ?? paradas[0]));
    } finally {
      setBuscandoGps(false);
    }
  };

  const mover = (i: number, d: -1 | 1) => {
    const xs = [...paradas];
    [xs[i], xs[i + d]] = [xs[i + d], xs[i]];
    cambiar(xs);
  };
  // «Visitada» guarda la visita para las estadísticas; «Pendiente» la quita.
  const marcar = (i: number) => {
    const p = paradas[i];
    setAviso('');
    if (!p.hecha) {
      let visitaId: string | undefined;
      try {
        const r = registrarVisita(p, new Date());
        visitaId = r.id;
        r.guardada.catch(() => setAviso('No se ha podido guardar la visita en las estadísticas.'));
      } catch {
        setAviso('No se ha podido guardar la visita en las estadísticas.');
      }
      cambiar(paradas.map((x, j) => (j === i ? { ...x, hecha: true, visitaId } : x)));
    } else {
      if (p.visitaId) anularVisita(p.visitaId).catch(() => setAviso('No se ha podido quitar la visita de las estadísticas.'));
      cambiar(paradas.map((x, j) => (j === i ? { ...x, hecha: false, visitaId: undefined } : x)));
    }
  };

  const enlaces = enlacesGoogleMaps(paradas);
  const pendientes = paradas.filter((p) => !p.hecha).length;
  const km = kmTotales(paradas.filter((p) => !p.hecha), salida);

  return (
    <section className="pagina">
      <h1 className="con-icono"><Icono nombre="ruta" cuadro /> Ruta del día</h1>
      {paradas.length === 0 ? (
        <p className="nota">
          Aún no hay paradas. Añádelas aquí abajo, desde el <Link to="/mapa">mapa</Link> o desde la ficha de una obra o empresa con «Añadir a la ruta».
        </p>
      ) : (
        <p className="nota">
          {pendientes} {pendientes === 1 ? 'parada pendiente' : 'paradas pendientes'}
          {paradas.length > pendientes && ` · ${paradas.length - pendientes} visitadas`}
          {pendientes > 1 && ` · unos ${formatearDistancia(km)} en línea recta${salida ? ' desde donde estás' : ''}`}
        </p>
      )}

      <SugerirRuta candidatas={candidatas} />

      {pendientes > 0 && (
        <div className="botones-fila">
          {enlaces.map((url, i) => (
            <a key={url} className="boton boton-enlace" href={url} target="_blank" rel="noopener noreferrer">
              <Icono nombre="abrir" /> Abrir en Google Maps{enlaces.length > 1 ? ` · tramo ${i + 1} (paradas ${i * PARADAS_POR_TRAMO + 1}–${Math.min((i + 1) * PARADAS_POR_TRAMO, pendientes)})` : ''}
            </a>
          ))}
          {pendientes > 1 && (
            <button type="button" className="boton-secundario-claro" disabled={buscandoGps} onClick={() => void ordenar()}>
              {buscandoGps ? 'Buscando tu ubicación…' : <><Icono nombre="gps" /> Ordenar por cercanía desde donde estoy</>}
            </button>
          )}
        </div>
      )}
      {aviso && <p className="error" role="alert">{aviso}</p>}

      {paradas.length > 0 && (
        <ol className="lista-ruta" aria-label="Paradas">
          {paradas.map((p, i) => {
            const anterior = i > 0 ? paradas[i - 1] : salida;
            const susEmpresas = p.tipo === 'obra' ? empresasDeObra(p.id) : [];
            // El VIP se mira en los datos actuales (la ruta guardada puede ser de antes de marcarlo).
            const vip = vipActual.has(claveParada(p));
            return (
              <li key={claveParada(p)} className={`parada ${p.hecha ? 'parada-hecha' : ''} ${vip ? 'parada-vip' : ''}`} aria-label={`Parada ${i + 1}: ${p.nombre}${vip ? ' (VIP)' : ''}`}>
                <div className="parada-cabecera">
                  <span className="parada-numero">{p.hecha ? <Icono nombre="hecho" /> : i + 1}{vip && <CoronaNumero />}</span>
                  <div className="parada-datos">
                    <Link className="con-icono" to={`${RUTA[p.tipo]}/${encodeURIComponent(p.id)}`}>
                      <Icono nombre={p.tipo} cuadro /> {p.nombre}
                    </Link>
                    {vip && <MarcaVip />}
                    <small>
                      {[p.municipio, anterior && `${formatearDistancia(distanciaKm(anterior.lat, anterior.lng, p.lat, p.lng))} desde ${i > 0 ? 'la anterior' : 'donde estás'}`].filter(Boolean).join(' · ')}
                    </small>
                    {susEmpresas.length > 0 && (
                      <div className="motivos">
                        {susEmpresas.map((e) => (
                          <span key={e.nombre} className={`motivo motivo-vinculada ${e.vip ? 'motivo-vip' : ''}`}>
                            <Icono nombre={e.vip ? 'vip' : e.tipo} tamano={14} /> {e.nombre}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="parada-acciones">
                  <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>
                    ↑
                  </button>
                  <button type="button" aria-label="Bajar" disabled={i === paradas.length - 1} onClick={() => mover(i, 1)}>
                    ↓
                  </button>
                  <a href={enlaceComoLlegar(p.lat, p.lng)} target="_blank" rel="noopener noreferrer">
                    Ir
                  </a>
                  <button type="button" onClick={() => marcar(i)}>
                    {p.hecha ? <><Icono nombre="deshacer" /> Pendiente</> : <><Icono nombre="hecho" /> Visitada</>}
                  </button>
                  <button type="button" aria-label={`Quitar ${p.nombre} de la ruta`} onClick={() => alternar(p)}>
                    <Icono nombre="cerrar" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <section className="bloque" aria-label="Añadir parada">
        <SelectorEmpresa
          etiqueta="Añadir parada (obra, constructora o instaladora)"
          opciones={opciones}
          seleccionados={[]}
          onCambio={(x) => {
            const p = candidatas.find((c) => claveParada(c) === x[0]);
            if (p) alternar(p);
          }}
        />
        <small className="ayuda">Solo aparecen las que tienen ubicación en el mapa.</small>
      </section>

      {paradas.length > 0 && (
        <section className="bloque">
          {confirmarVaciar ? (
            <div className="botones-fila">
              <p>¿Vaciar la ruta? Se quitan todas las paradas (las obras y empresas no se tocan).</p>
              <button type="button" className="boton-peligro" onClick={() => { cambiar([]); setSalida(null); setConfirmarVaciar(false); }}>
                Sí, vaciar
              </button>
              <button type="button" className="boton-secundario-claro" onClick={() => setConfirmarVaciar(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button type="button" className="boton-secundario-claro" onClick={() => setConfirmarVaciar(true)}>
              Vaciar ruta
            </button>
          )}
        </section>
      )}
    </section>
  );
}
