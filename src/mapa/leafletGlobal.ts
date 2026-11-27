// leaflet.markercluster 1.x se engancha a la variable global "L".
// Este módulo la define antes de cargar el plugin.
import L from 'leaflet';

(window as unknown as { L: typeof L }).L = L;

export default L;
