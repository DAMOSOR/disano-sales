import { Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { BottomNav } from './BottomNav';

export function AppLayout() {
  const { usuario, salir } = useAuth();
  return (
    <div className="app">
      <header className="cabecera">
        <span className="marca-pequena">DISANO SALES</span>
        <button type="button" className="boton-secundario" onClick={salir} title={usuario?.email ?? ''}>
          Salir
        </button>
      </header>
      <div className="contenido">
        <Outlet />
      </div>
      <BottomNav />
    </div>
  );
}
