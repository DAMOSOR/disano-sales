import type { PosicionUsuario } from './MapaLeaflet';

/** Mensaje claro para cada fallo del GPS. */
export function mensajeErrorGps(codigo: number): string {
  switch (codigo) {
    case 1:
      return 'Permiso de ubicación denegado. Actívalo en los ajustes del navegador para esta web.';
    case 2:
      return 'No se ha podido obtener la ubicación. Comprueba que el GPS está activado.';
    case 3:
      return 'El GPS ha tardado demasiado. Inténtalo de nuevo.';
    default:
      return 'No se ha podido obtener la ubicación.';
  }
}

/** Pide la posición actual al dispositivo (GPS en el móvil). */
export function obtenerPosicion(): Promise<PosicionUsuario> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este dispositivo o navegador no permite obtener la ubicación.'));
      return;
    }
    if (!window.isSecureContext) {
      reject(new Error('La ubicación solo funciona con conexión segura (https) o en localhost.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }),
      (err) => reject(new Error(mensajeErrorGps(err.code))),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  });
}
