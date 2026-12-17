import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthPage } from './pages/AuthPage';
import { Dashboard } from './pages/Dashboard';
import { Clients } from './pages/Clients';
import { Profile } from './pages/Profile';
import { AdminWorkspace } from './pages/AdminWorkspace';
import { Studio } from './pages/Studio';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { Workspace } from './pages/Workspace';

function App() {
  // Куда отправить с корня: админу — его коворкинг, остальным — расписание
  const startPath = localStorage.getItem('userRole') === 'ADMIN' ? '/admin/workspace' : '/dashboard';

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to={startPath} replace />} />
        <Route path="/auth" element={<AuthPage />} />

        {/* Защищённые разделы внутри Layout */}
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/studio" element={<Studio />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/workspace" element={<Workspace />} />
            <Route path="/admin/workspace" element={<AdminWorkspace />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to={startPath} replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;