import type { Recordatorio } from './tipos';

const dos = (n: number) => String(n).padStart(2, '0');

/** Fecha y hora local en formato "AAAA-MM-DDTHH:MM" (el mismo con el que se guardan). */
export function formatoLocal(d: Date): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

export const ahoraLocal = () => formatoLocal(new Date());

/** Pendiente y con la hora ya cumplida. */
export const vencido = (r: Recordatorio, ahora: string) => !r.hecho && r.fecha <= ahora;

/** "mar, 3 dic 2026, 09:00" */
export function textoFecha(fecha: string): string {
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return fecha;
  return d.toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Enlace para crear el evento en Google Calendar (abre la app del calendario en el móvil).
 * El calendario es quien avisa aunque DISANO SALES esté cerrada.
 */
export function enlaceCalendario(r: Recordatorio, nombre: string): string {
  const inicio = new Date(r.fecha);
  const fin = new Date(inicio.getTime() + 30 * 60 * 1000);
  const f = (d: Date) => formatoLocal(d).replace(/[-:]/g, '') + '00';
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${nombre}: ${r.mensaje}`.slice(0, 200),
    dates: `${f(inicio)}/${f(fin)}`,
    ctz: 'Europe/Madrid',
    details: `Recordatorio de DISANO SALES\n${nombre}\n\n${r.mensaje}`,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
