import { useEffect, useRef, useState } from 'react';
import L from '../../mapa/leafletGlobal';
import 'leaflet/dist/leaflet.css';
import { centroInicial, limitesNavegacion, ZOOM_INICIAL, dentroDelAmbito } from '../../mapa/ambito';
import { listaProvincias } from '../../espacio/espacio';
import { obtenerPosicion } from '../../mapa/geolocalizacion';
import type { Ubicacion } from '../tipos';
import { Icono } from '../../components/Icono';

interface Props {
  inicial?: Ubicacion;
  /** Dónde abrir el mapa si aún no hay punto (por defecto, la zona del usuario). */
  centro?: [number, number];
  onElegir: (u: Ubicacion) => void;
  onCancelar: () => void;
}

export const ORIGEN_MAPA = 'Marcada en el mapa';
const redondear = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Elegir un punto tocando el mapa (o con el GPS): para obras sin calle ni número todavía.
 * Satélite para reconocer el terreno; el punto se puede ajustar tocando otra vez.
 */
export default function MapaSelector({ inicial, centro, onElegir, onCancelar }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const marca = useRef<L.Marker | null>(null);
  const [punto, setPunto] = useState<{ lat: number; lng: number } | null>(inicial ? { lat: inicial.lat, lng: inicial.lng } : null);
  const [aviso, setAviso] = useState('');
  const [buscando, setBuscando] = useState(false);

  const poner = (lat: number, lng: number) => {
    const p = { lat: redondear(lat), lng: redondear(lng) };
    setPunto(p);
    setAviso(dentroDelAmbito(p.lat, p.lng) ? '' : `Ese punto está fuera de las provincias de ${listaProvincias('y')}.`);
    const m = mapa.current;
    if (!m) return;
    if (!marca.current) {
      marca.current = L.marker([p.lat, p.lng], {
        icon: L.divIcon({ className: 'marcador marcador-obra marcador-activo', iconSize: [26, 26], iconAnchor: [13, 13] }),
        draggable: true,
      }).addTo(m);
      marca.current.on('dragend', () => {
        const ll = marca.current!.getLatLng();
        poner(ll.lat, ll.lng);
      });
    } else {
      marca.current.setLatLng([p.lat, p.lng]);
    }
  };

  useEffect(() => {
    if (!contenedor.current) return;
    const m = L.map(contenedor.current, {
      center: inicial ? [inicial.lat, inicial.lng] : (centro ?? centroInicial()),
      zoom: inicial ? 17 : centro ? 12 : ZOOM_INICIAL,
      maxBounds: limitesNavegacion(),
    });
    const calles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    });
    // Ortofoto del IGN (PNOA): permite ver la parcela aunque aún no tenga calles.
    const satelite = L.tileLayer.wms('https://www.ign.es/wms-inspire/pnoa-ma', {
      layers: 'OI.OrthoimageCoverage',
      format: 'image/jpeg',
      maxZoom: 20,
      attribution: 'PNOA © IGN',
    });
    calles.addTo(m);
    L.control.layers({ Calles: calles, Satélite: satelite }, undefined, { position: 'topright' }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => poner(e.latlng.lat, e.latlng.lng));
    mapa.current = m;
    if (inicial) poner(inicial.lat, inicial.lng);
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(contenedor.current);
    return () => {
      obs.disconnect();
      m.remove();
      mapa.current = null;
      marca.current = null;
    };
    // Solo al abrir el selector.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const miUbicacion = async () => {
    setBuscando(true);
    setAviso('');
    try {
      const p = await obtenerPosicion();
      poner(p.lat, p.lng);
      mapa.current?.setView([p.lat, p.lng], 17);
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se ha podido obtener tu ubicación.');
    } finally {
      setBuscando(false);
    }
  };

  const valido = punto !== null && dentroDelAmbito(punto.lat, punto.lng);

  return (
    <div className="mapa-selector" role="group" aria-label="Elegir el punto en el mapa">
      <p className="ayuda">Toca el mapa donde está la obra (puedes arrastrar el punto). Con «Satélite» ves el terreno aunque no haya calles.</p>
      <div ref={contenedor} className="mapa-selector-mapa" />
      <p className="nota" aria-live="polite">
        {punto ? `Punto: ${punto.lat.toFixed(6)}, ${punto.lng.toFixed(6)}` : 'Aún no has marcado ningún punto.'}
      </p>
      {aviso && <p className="error">{aviso}</p>}
      <div className="botones-fila">
        <button type="button" className="boton-secundario-claro" onClick={() => void miUbicacion()} disabled={buscando}>
          {buscando ? 'Buscando…' : <><Icono nombre="gps" /> Estoy aquí</>}
        </button>
        <button type="button" className="boton" disabled={!valido} onClick={() => punto && onElegir({ ...punto, origen: ORIGEN_MAPA })}>
          Guardar este punto
        </button>
        <button type="button" className="boton-secundario-claro" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
