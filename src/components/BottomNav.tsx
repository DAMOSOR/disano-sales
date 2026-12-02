import { NavLink, useLocation } from 'react-router-dom';

export const SECCIONES = [
  { ruta: '/mapa', etiqueta: 'Mapa', icono: '🗺️', tambien: [] },
  { ruta: '/empresas', etiqueta: 'Instaladoras', icono: '⚡', tambien: ['/instaladoras'] },
  { ruta: '/constructoras', etiqueta: 'Constructoras', icono: '🏢', tambien: [] },
  // Licitaciones (fase 5) y Seguimiento (oportunidades) siguen accesibles por su dirección, pero no en la barra.
  { ruta: '/obras', etiqueta: 'Obras', icono: '🏗️', tambien: ['/obras/'] },
] as const;

export function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="nav-inferior" aria-label="Navegación principal">
      {SECCIONES.map((s) => (
        <NavLink
          key={s.ruta}
          to={s.ruta}
          className={({ isActive }) =>
            `nav-boton ${isActive || s.tambien.some((r: string) => pathname.startsWith(r)) ? 'active' : ''}`
          }
        >
          <span aria-hidden="true" className="nav-icono">{s.icono}</span>
          <span>{s.etiqueta}</span>
        </NavLink>
      ))}
    </nav>
  );
}
