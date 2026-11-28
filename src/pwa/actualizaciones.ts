import { registerSW } from 'virtual:pwa-register';

/** Cada cuánto se comprueba si hay versión nueva mientras la app está abierta. */
const CADA_MS = 60 * 60 * 1000;

/**
 * Mantiene la app instalada al día.
 * Una PWA que se reanuda desde segundo plano no busca versiones nuevas por sí sola,
 * así que se comprueba al volver a primer plano y cada hora. Con «autoUpdate»,
 * cuando hay versión nueva se activa y la página se recarga sola.
 */
export function activarActualizaciones(): void {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      const comprobar = () => {
        if (navigator.onLine) void registro.update().catch(() => {});
      };
      setInterval(comprobar, CADA_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') comprobar();
      });
    },
  });
}
