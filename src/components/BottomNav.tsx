import { NavLink, useLocation } from 'react-router-dom';
import { Icono, type NombreIcono } from './Icono';

export const SECCIONES = [
  { ruta: '/mapa', etiqueta: 'Mapa', icono: 'mapa', tambien: [] },
  { ruta: '/empresas', etiqueta: 'Instaladoras', icono: 'instaladora', tambien: ['/instaladoras'] },
  { ruta: '/constructoras', etiqueta: 'Constructoras', icono: 'constructora', tambien: [] },
  // Licitaciones (fase 5) y Seguimiento (oportunidades) siguen accesibles por su dirección, pero no en la barra.
  { ruta: '/obras', etiqueta: 'Obras', icono: 'obra', tambien: ['/obras/'] },
] as const satisfies ReadonlyArray<{ ruta: string; etiqueta: string; icono: NombreIcono; tambien: readonly string[] }>;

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
          <Icono nombre={s.icono} cuadro />
          <span>{s.etiqueta}</span>
        </NavLink>
      ))}
    </nav>
  );
}
