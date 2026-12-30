import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { firebaseConfigurado } from './firebase/config';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { ModuloPendiente } from './pages/ModuloPendiente';
import { ConfigPendiente } from './pages/ConfigPendiente';
import { EspacioProvider } from './espacio/EspacioContext';
import { EmpresasProvider } from './empresas/EmpresasContext';
import { ComercialProvider } from './comercial/ComercialContext';

// El mapa (Leaflet) se descarga aparte para que el inicio de la app sea más rápido.
const MapaPage = lazy(() => import('./pages/MapaPage'));
const EmpresasPage = lazy(() => import('./pages/EmpresasPage'));
const ConstructorasPage = lazy(() => import('./pages/ConstructorasPage'));
const EmpresaFichaPage = lazy(() => import('./pages/EmpresaFichaPage'));
const SeguimientoPage = lazy(() => import('./pages/SeguimientoPage'));
const ObraPage = lazy(() => import('./pages/ObraPage'));
const ObrasPage = lazy(() => import('./pages/ObrasPage'));
const RutaPage = lazy(() => import('./pages/RutaPage'));
const RecordatoriosPage = lazy(() => import('./pages/RecordatoriosPage'));
const OportunidadPage = lazy(() => import('./pages/OportunidadPage'));
const EstadisticasPage = lazy(() => import('./pages/EstadisticasPage'));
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
        <Route path="/constructoras" element={<Suspense fallback={cargandoPagina}><ConstructorasPage /></Suspense>} />
        <Route path="/constructoras/:id" element={<Suspense fallback={cargandoPagina}><EmpresaFichaPage key="c" tipo="constructora" /></Suspense>} />
        <Route path="/instaladoras/:id" element={<Suspense fallback={cargandoPagina}><EmpresaFichaPage key="i" tipo="instaladora" /></Suspense>} />
        <Route path="/licitaciones" element={<ModuloPendiente titulo="Licitaciones" />} />
        <Route path="/seguimiento" element={<Suspense fallback={cargandoPagina}><SeguimientoPage /></Suspense>} />
        <Route path="/obras" element={<Suspense fallback={cargandoPagina}><ObrasPage /></Suspense>} />
        <Route path="/obras/:id" element={<Suspense fallback={cargandoPagina}><ObraPage /></Suspense>} />
        <Route path="/ruta" element={<Suspense fallback={cargandoPagina}><RutaPage /></Suspense>} />
        <Route path="/recordatorios" element={<Suspense fallback={cargandoPagina}><RecordatoriosPage /></Suspense>} />
        <Route path="/estadisticas" element={<Suspense fallback={cargandoMapa}><EstadisticasPage /></Suspense>} />
        <Route path="/oportunidades/:id" element={<Suspense fallback={cargandoPagina}><OportunidadPage /></Suspense>} />
      </Route>
      <Route path="*" element={<Navigate to="/mapa" replace />} />
    </Routes>
  );
}

function Contenido() {
  const { usuario, cargando } = useAuth();
  if (cargando) return <main className="centrado"><p className="nota">Cargando…</p></main>;
  if (!usuario) return <LoginPage />;
  // Instaladoras: se cargan una vez por sesión. Datos comerciales: en tiempo real.
  return (
    <EspacioProvider key={usuario.uid} uid={usuario.uid}>
      <EmpresasProvider>
        <ComercialProvider>
          <Rutas />
        </ComercialProvider>
      </EmpresasProvider>
    </EspacioProvider>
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
