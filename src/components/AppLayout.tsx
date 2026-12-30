import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useComercialOpcional } from '../comercial/ComercialContext';
import { useAhora } from '../comercial/componentes/Recordatorios';
import { vencido } from '../comercial/recordatorios';
import { SelectorEspacio } from '../espacio/EspacioContext';
import { BottomNav } from './BottomNav';
import { useRuta } from '../ruta/ruta';
import { Icono } from './Icono';

export function AppLayout() {
  const { usuario, salir } = useAuth();
  const comercial = useComercialOpcional();
  const ahora = useAhora();
  const { pathname } = useLocation();
  const { paradas } = useRuta();
  const paradasPendientes = paradas.filter((p) => !p.hecha).length;
  const [avisoCerrado, setAvisoCerrado] = useState(0);
  const recordatorios = comercial?.recordatorios ?? [];
  const tocan = recordatorios.filter((r) => vencido(r, ahora)).length;
  const pendientes = recordatorios.filter((r) => !r.hecho).length;
  // El aviso vuelve a salir si aparecen más recordatorios que tocan.
  const verAviso = tocan > avisoCerrado && pathname !== '/recordatorios';

  return (
    <div className="app">
      <header className="cabecera">
        <span className="marca-pequena">DISANO SALES</span>
        <div className="cabecera-acciones">
          <Link to="/estadisticas" className="boton-campana" aria-label="Estadísticas">
            <Icono nombre="estadisticas" tamano={24} />
          </Link>
          <Link to="/ruta" className="boton-campana" aria-label={`Ruta del día: ${paradasPendientes} paradas`}>
            <Icono nombre="ruta" tamano={24} />{paradasPendientes > 0 && <span className="campana-numero">{paradasPendientes}</span>}
          </Link>
          <Link
            to="/recordatorios"
            className={`boton-campana ${tocan > 0 ? 'campana-activa' : ''}`}
            aria-label={tocan > 0 ? `Recordatorios: ${tocan} ya tocan` : `Recordatorios: ${pendientes} pendientes`}
          >
            <Icono nombre="recordatorio" tamano={24} />{(tocan || pendientes) > 0 && <span className="campana-numero">{tocan || pendientes}</span>}
          </Link>
          <button type="button" className="boton-secundario" onClick={salir} title={usuario?.email ?? ''}>
            Salir
          </button>
        </div>
      </header>
      <SelectorEspacio />
      {verAviso && (
        <div className="aviso-recordatorios" role="alert">
          <Link to="/recordatorios" onClick={() => setAvisoCerrado(tocan)}>
            <Icono nombre="recordatorio" /> {tocan === 1 ? 'Tienes 1 recordatorio que ya toca' : `Tienes ${tocan} recordatorios que ya tocan`} · Ver
          </Link>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setAvisoCerrado(tocan)}>
            <Icono nombre="cerrar" />
          </button>
        </div>
      )}
      <div className="contenido">
        <Outlet />
      </div>
      <BottomNav />
    </div>
  );
}
