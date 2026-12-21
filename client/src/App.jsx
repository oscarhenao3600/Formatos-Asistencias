import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import EventosPage from './pages/EventosPage';
import EventoDetailPage from './pages/EventoDetailPage';
import RepositorioPdfsPage from './pages/RepositorioPdfsPage';
import UsuariosPage from './pages/UsuariosPage';
import DependenciasPage from './pages/DependenciasPage';
import ConfiguracionPage from './pages/ConfiguracionPage';
import PublicAsistenciaPage from './pages/PublicAsistenciaPage';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-semibold text-slate-500">
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === 'lector' ? '/repositorio-pdfs' : '/eventos'} replace />;
  }

  return <Layout>{children}</Layout>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'lector' ? '/repositorio-pdfs' : '/eventos'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Ruta pública para los asistentes (enlace directo y Código QR) */}
          <Route path="/a/:slug" element={<PublicAsistenciaPage />} />

          {/* Login institucional */}
          <Route path="/login" element={<LoginPage />} />

          {/* Rutas protegidas por Rol */}
          <Route
            path="/eventos"
            element={
              <ProtectedRoute allowedRoles={['admin', 'funcionario']}>
                <EventosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/eventos/:id"
            element={
              <ProtectedRoute allowedRoles={['admin', 'funcionario']}>
                <EventoDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/repositorio-pdfs"
            element={
              <ProtectedRoute allowedRoles={['admin', 'funcionario', 'lector']}>
                <RepositorioPdfsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/usuarios"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <UsuariosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dependencias"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <DependenciasPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/configuracion"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <ConfiguracionPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
