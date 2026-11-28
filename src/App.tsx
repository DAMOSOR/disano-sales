import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { firebaseConfigurado } from './firebase/config';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { ModuloPendiente } from './pages/ModuloPendiente';
import { ConfigPendiente } from './pages/ConfigPendiente';
import { EmpresasProvider } from './empresas/EmpresasContext';

// El mapa (Leaflet) se descarga aparte para que el inicio de la app sea más rápido.
const MapaPage = lazy(() => import('./pages/MapaPage'));
const EmpresasPage = lazy(() => import('./pages/EmpresasPage'));
const cargandoMapa = <p className="nota pagina">Cargando mapa…</p>;
const cargandoPagina = <p className="nota pagina">Cargando…</p>;

export function Rutas() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route
          path="/mapa"
          element={
            <Suspense fallback={cargandoMapa}>
              <MapaPage />
            </Suspense>
          }
        />
        <Route
          path="/empresas"
          element={
            <Suspense fallback={cargandoPagina}>
              <EmpresasPage />
            </Suspense>
          }
        />
        <Route path="/licitaciones" element={<ModuloPendiente titulo="Licitaciones" />} />
        <Route path="/seguimiento" element={<ModuloPendiente titulo="Seguimiento" />} />
      </Route>
      <Route path="*" element={<Navigate to="/mapa" replace />} />
    </Routes>
  );
}

function Contenido() {
  const { usuario, cargando } = useAuth();
  if (cargando) return <main className="centrado"><p className="nota">Cargando…</p></main>;
  if (!usuario) return <LoginPage />;
  // Las empresas se cargan una vez por sesión y las comparten Mapa y Empresas.
  return (
    <EmpresasProvider>
      <Rutas />
    </EmpresasProvider>
  );
}

export default function App() {
  if (!firebaseConfigurado) return <ConfigPendiente />;
  // HashRouter: las rutas van tras "#", lo que evita errores 404 en GitHub Pages.
  return (
    <AuthProvider>
      <HashRouter>
        <Contenido />
      </HashRouter>
    </AuthProvider>
  );
}
