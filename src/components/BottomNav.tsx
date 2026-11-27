import { NavLink } from 'react-router-dom';

export const SECCIONES = [
  { ruta: '/mapa', etiqueta: 'Mapa', icono: '🗺️' },
  { ruta: '/empresas', etiqueta: 'Empresas', icono: '🏢' },
  { ruta: '/licitaciones', etiqueta: 'Licitaciones', icono: '📄' },
  { ruta: '/seguimiento', etiqueta: 'Seguimiento', icono: '📝' },
] as const;

export function BottomNav() {
  return (
    <nav className="nav-inferior" aria-label="Navegación principal">
      {SECCIONES.map((s) => (
        <NavLink key={s.ruta} to={s.ruta} className="nav-boton">
          <span aria-hidden="true" className="nav-icono">{s.icono}</span>
          <span>{s.etiqueta}</span>
        </NavLink>
      ))}
    </nav>
  );
}
