import {
  IconArrowBackUp, IconArrowsShuffle, IconBell, IconBolt, IconBuilding, IconCalendar, IconChartBar, IconCheck, IconClock, IconCrane, IconCrownFilled,
  IconCurrentLocation, IconDeviceMobile, IconHelmet, IconLink, IconMail, IconMap, IconMapPin, IconMicrophone, IconPhone,
  IconPlayerPlay, IconPlayerStop, IconRefresh, IconRoute, IconSparkles, IconTarget, IconX, type Icon,
} from '@tabler/icons-react';

/** Iconos de la app (Tabler, van dentro de la app: no dependen de internet). */
const ICONOS = {
  obra: IconCrane,
  constructora: IconBuilding,
  instaladora: IconBolt,
  mapa: IconMap,
  ruta: IconRoute,
  cercanas: IconTarget,
  gps: IconCurrentLocation,
  lugar: IconMapPin,
  sugerir: IconSparkles,
  mezcla: IconArrowsShuffle,
  recordatorio: IconBell,
  reloj: IconClock,
  enlace: IconLink,
  dictar: IconMicrophone,
  parar: IconPlayerStop,
  telefono: IconPhone,
  correo: IconMail,
  movil: IconDeviceMobile,
  calendario: IconCalendar,
  jefe: IconHelmet,
  hecho: IconCheck,
  deshacer: IconArrowBackUp,
  otra: IconRefresh,
  abrir: IconPlayerPlay,
  cerrar: IconX,
  vip: IconCrownFilled,
  estadisticas: IconChartBar,
} satisfies Record<string, Icon>;
export type NombreIcono = keyof typeof ICONOS;

/** Color del cuadro según lo que representa. */
const TONO: Partial<Record<NombreIcono, string>> = {
  obra: 'ambar',
  reloj: 'ambar',
  constructora: 'morado',
  instaladora: 'azul',
  gps: 'azul',
  enlace: 'azul',
  mapa: 'verde',
  ruta: 'verde',
  cercanas: 'verde',
  sugerir: 'rosa',
  recordatorio: 'rojo',
  vip: 'oro',
  estadisticas: 'azul',
};

/**
 * Icono de línea. Con `cuadro`, va dentro de un cuadrado de color suave (obra ámbar,
 * constructora morado, instaladora azul…). Es decorativo: el texto de al lado lo explica.
 */
export function Icono({ nombre, cuadro = false, tamano }: { nombre: NombreIcono; cuadro?: boolean; tamano?: number }) {
  const Componente = ICONOS[nombre];
  const svg = <Componente size={tamano ?? (cuadro ? 20 : 18)} stroke={1.8} aria-hidden="true" className="icono" />;
  if (!cuadro) return svg;
  return (
    <span className={`icono-cuadro tono-${TONO[nombre] ?? 'gris'}`} aria-hidden="true">
      {svg}
    </span>
  );
}
