import { useEffect, useRef } from 'react';
import L from '../mapa/leafletGlobal';
import 'leaflet/dist/leaflet.css';
import { CENTRO_VALENCIA, LIMITES_NAVEGACION, ZOOM_INICIAL, ZOOM_MINIMO } from '../mapa/ambito';

/** Colores de menos (azul) a más (rojo) concentración. */
const COLORES: Array<[number, string]> = [
  [0.15, '#2c7bb6'],
  [0.4, '#00a6ca'],
  [0.55, '#5ccf8a'],
  [0.7, '#f9d057'],
  [0.85, '#f29e2e'],
  [1, '#d7191c'],
];

/**
 * Capa de calor dibujada en un canvas: cada punto deja una mancha difuminada y, donde se
 * acumulan muchas, el color pasa de azul a rojo. Se redibuja al mover o hacer zoom.
 */
class CapaCalor extends L.Layer {
  private mapa: L.Map | null = null;
  private lienzo: HTMLCanvasElement | null = null;
  private paleta: Uint8ClampedArray | null = null;
  private puntos: Array<[number, number]> = [];

  setPuntos(p: Array<[number, number]>) {
    this.puntos = p;
    this.dibujar();
  }

  onAdd(map: L.Map) {
    this.mapa = map;
    this.lienzo = L.DomUtil.create('canvas', 'capa-calor leaflet-zoom-hide');
    map.getPanes().overlayPane.appendChild(this.lienzo);
    map.on('moveend zoomend resize viewreset', this.dibujar, this);
    this.dibujar();
    return this;
  }

  onRemove(map: L.Map) {
    map.off('moveend zoomend resize viewreset', this.dibujar, this);
    this.lienzo?.remove();
    this.lienzo = null;
    this.mapa = null;
    return this;
  }

  private obtenerPaleta(): Uint8ClampedArray | null {
    if (this.paleta) return this.paleta;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 1;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    for (const [pos, color] of COLORES) g.addColorStop(pos, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 1);
    this.paleta = ctx.getImageData(0, 0, 256, 1).data;
    return this.paleta;
  }

  private dibujar() {
    const m = this.mapa;
    const c = this.lienzo;
    if (!m || !c) return;
    const tam = m.getSize();
    c.width = tam.x;
    c.height = tam.y;
    L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0, 0]));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const paleta = this.obtenerPaleta();
    if (!ctx || !paleta || tam.x === 0 || tam.y === 0) return;
    ctx.clearRect(0, 0, tam.x, tam.y);

    // Mancha difuminada; algo mayor al acercarse.
    const r = Math.round(Math.max(14, Math.min(40, 4 + m.getZoom() * 2.4)));
    const sello = document.createElement('canvas');
    sello.width = sello.height = r * 2;
    const sc = sello.getContext('2d');
    if (!sc) return;
    const rg = sc.createRadialGradient(r, r, 0, r, r, r);
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    sc.fillStyle = rg;
    sc.fillRect(0, 0, r * 2, r * 2);

    const visibles = this.puntos
      .map(([lat, lng]) => m.latLngToContainerPoint([lat, lng]))
      .filter((p) => p.x >= -r && p.y >= -r && p.x <= tam.x + r && p.y <= tam.y + r);
    // Con muchos puntos, cada uno pesa menos: así las zonas densas no se saturan en rojo.
    ctx.globalAlpha = Math.min(0.35, Math.max(0.05, 2.5 / Math.sqrt(visibles.length || 1)));
    for (const p of visibles) ctx.drawImage(sello, p.x - r, p.y - r);
    ctx.globalAlpha = 1;

    // Colorear según la acumulación (el canal alfa).
    const img = ctx.getImageData(0, 0, tam.x, tam.y);
    const d = img.data;
    for (let i = 3; i < d.length; i += 4) {
      const a = d[i];
      if (!a) continue;
      const j = a * 4;
      d[i - 3] = paleta[j];
      d[i - 2] = paleta[j + 1];
      d[i - 1] = paleta[j + 2];
      d[i] = Math.min(210, 40 + a);
    }
    ctx.putImageData(img, 0, 0);
  }
}

/** Mapa con la capa de calor. Al cambiar los puntos, se encuadran la primera vez. */
export default function MapaCalor({ puntos }: { puntos: Array<[number, number]> }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<CapaCalor | null>(null);
  const encuadrado = useRef(false);
  const ultimos = useRef(puntos);
  ultimos.current = puntos;

  // Encuadra los puntos una sola vez, cuando el mapa ya tiene tamaño en pantalla.
  const encuadrar = () => {
    const m = mapa.current;
    if (encuadrado.current || !m || ultimos.current.length === 0) return;
    m.invalidateSize();
    const t = m.getSize();
    if (!t.x || !t.y) return;
    encuadrado.current = true;
    m.fitBounds(L.latLngBounds(ultimos.current), { padding: [20, 20], maxZoom: 12 });
  };

  useEffect(() => {
    if (!contenedor.current) return;
    const m = L.map(contenedor.current, {
      center: CENTRO_VALENCIA,
      zoom: ZOOM_INICIAL,
      minZoom: ZOOM_MINIMO,
      maxBounds: LIMITES_NAVEGACION,
      maxBoundsViscosity: 0.8,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    capa.current = new CapaCalor().addTo(m);
    mapa.current = m;
    const obs = new ResizeObserver(() => {
      m.invalidateSize();
      encuadrar();
    });
    obs.observe(contenedor.current);
    return () => {
      obs.disconnect();
      m.remove();
      mapa.current = null;
      capa.current = null;
    };
  }, []);

  useEffect(() => {
    capa.current?.setPuntos(puntos);
    encuadrar();
  }, [puntos]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={contenedor} className="mapa-calor" role="img" aria-label={`Mapa de calor con ${puntos.length} puntos`} />;
}
