import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import L from './leafletGlobal';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import {
  CENTRO_VALENCIA,
  LIMITES_AMBITO,
  LIMITES_NAVEGACION,
  ZOOM_INICIAL,
  ZOOM_MINIMO,
} from './ambito';
import type { EmpresaMapa } from './tipos';

export interface PosicionUsuario {
  lat: number;
  lng: number;
  precision: number; // metros
}

export interface MapaControl {
  verAmbitoCompleto: () => void;
  /** Encuadra el mapa para que se vean todos estos puntos. */
  encuadrar: (puntos: Array<{ lat: number; lng: number }>) => void;
  irAEmpresa: (empresa: EmpresaMapa) => void;
  irAPosicion: (p: PosicionUsuario) => void;
}

interface Props {
  empresas: EmpresaMapa[];
  seleccionadaId: string | null;
  posicionUsuario: PosicionUsuario | null;
  onSeleccionar: (empresa: EmpresaMapa) => void;
  controlRef?: Ref<MapaControl>;
}

const CORONA =
  '<svg class="corona-vip" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 19h-14c-.5 0 -.9 -.3 -1 -.8l-2 -10c0 -.4 .1 -.8 .5 -1.1c.4 -.2 .8 -.2 1.1 0l4.1 3.3l3.4 -5.1c.4 -.6 1.3 -.6 1.7 0l3.4 5.1l4.1 -3.3c.3 -.3 .8 -.3 1.1 0c.4 .2 .5 .6 .5 1.1l-2 10c0 .5 -.5 .8 -1 .8z"/></svg>';

/** VIP: instaladoras y constructoras marcadas (las obras no tienen VIP). */
const esVip = (e: EmpresaMapa) => e.vip === true && e.tipo !== 'obra';

function icono(empresa: EmpresaMapa, seleccionada: boolean): L.DivIcon {
  const clases = [
    'marcador',
    empresa.tipo === 'constructora' ? 'marcador-constructora' : empresa.tipo === 'obra' ? 'marcador-obra' : '',
    empresa.prueba ? 'marcador-prueba' : '',
    esVip(empresa) ? 'marcador-vip' : '',
    seleccionada ? 'marcador-activo' : '',
  ]
    .filter(Boolean)
    .join(' ');
  // Corona dorada encima del punto para las VIP.
  const html = esVip(empresa) ? CORONA : '';
  return L.divIcon({ className: clases, html, iconSize: [26, 26], iconAnchor: [13, 13] });
}

export default function MapaLeaflet({ empresas, seleccionadaId, posicionUsuario, onSeleccionar, controlRef }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const grupo = useRef<L.MarkerClusterGroup | null>(null);
  // Las VIP van aparte, sin agrupar, para que su corona se vea siempre.
  const capaVip = useRef<L.LayerGroup | null>(null);
  const marcadores = useRef(new Map<string, L.Marker>());
  const capaUsuario = useRef<L.LayerGroup | null>(null);
  const onSeleccionarRef = useRef(onSeleccionar);
  onSeleccionarRef.current = onSeleccionar;

  // Crear el mapa una sola vez.
  useEffect(() => {
    if (!contenedor.current) return;
    const m = L.map(contenedor.current, {
      center: CENTRO_VALENCIA,
      zoom: ZOOM_INICIAL,
      minZoom: ZOOM_MINIMO,
      maxBounds: LIMITES_NAVEGACION,
      maxBoundsViscosity: 0.8,
      zoomControl: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);

    grupo.current = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 50,
      chunkedLoading: true,
    }).addTo(m);
    capaVip.current = L.layerGroup().addTo(m);
    // Capa propia por encima de los marcadores para que "Estás aquí" siempre se vea.
    m.createPane('usuario').style.zIndex = '650';
    capaUsuario.current = L.layerGroup().addTo(m);
    mapa.current = m;

    // El contenedor puede cambiar de tamaño (rotar el móvil, teclado...).
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(contenedor.current);

    return () => {
      obs.disconnect();
      m.remove();
      mapa.current = null;
      grupo.current = null;
      capaVip.current = null;
      marcadores.current.clear();
    };
  }, []);

  // Pintar marcadores cuando cambian las empresas.
  useEffect(() => {
    const g = grupo.current;
    const v = capaVip.current;
    if (!g || !v) return;
    g.clearLayers();
    v.clearLayers();
    marcadores.current.clear();
    const nuevos = empresas.map((e) => {
      const mk = L.marker([e.lat, e.lng], {
        icon: icono(e, e.id === seleccionadaId),
        title: e.nombre,
        alt: e.nombre,
        keyboard: true,
        // Las VIP quedan por encima de los demás puntos.
        zIndexOffset: esVip(e) ? 1000 : 0,
      });
      mk.on('click', () => onSeleccionarRef.current(e));
      marcadores.current.set(e.id, mk);
      return mk;
    });
    g.addLayers(nuevos.filter((_, i) => !esVip(empresas[i])));
    nuevos.filter((_, i) => esVip(empresas[i])).forEach((mk) => mk.addTo(v));
    // El resaltado de la seleccionada lo aplica el efecto siguiente.
  }, [empresas]);

  // Resaltar la empresa seleccionada.
  useEffect(() => {
    for (const e of empresas) {
      marcadores.current.get(e.id)?.setIcon(icono(e, e.id === seleccionadaId));
    }
  }, [seleccionadaId, empresas]);

  // Posición del usuario: punto azul + círculo de precisión.
  useEffect(() => {
    const capa = capaUsuario.current;
    if (!capa) return;
    capa.clearLayers();
    if (!posicionUsuario) return;
    const { lat, lng, precision } = posicionUsuario;
    L.circle([lat, lng], { radius: precision, color: '#1a73e8', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(capa);
    L.circleMarker([lat, lng], { pane: 'usuario', radius: 9, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 })
      .bindTooltip('Estás aquí')
      .addTo(capa);
  }, [posicionUsuario]);

  useImperativeHandle(controlRef, () => ({
    verAmbitoCompleto: () => mapa.current?.fitBounds(LIMITES_AMBITO, { padding: [16, 16] }),
    encuadrar: (puntos) => {
      if (puntos.length === 0) return;
      mapa.current?.fitBounds(L.latLngBounds(puntos.map((p) => [p.lat, p.lng] as [number, number])), { padding: [24, 24], maxZoom: 14 });
    },
    irAEmpresa: (e) => {
      const mk = marcadores.current.get(e.id);
      if (mk && grupo.current && !esVip(e)) {
        // Abre el grupo si el marcador está dentro de una agrupación.
        grupo.current.zoomToShowLayer(mk, () => mapa.current?.panTo([e.lat, e.lng]));
      } else {
        mapa.current?.setView([e.lat, e.lng], 16);
      }
    },
    irAPosicion: (p) => mapa.current?.setView([p.lat, p.lng], Math.max(mapa.current.getZoom(), 14)),
  }));

  return <div ref={contenedor} className="mapa-lienzo" role="application" aria-label="Mapa de empresas" />;
}
