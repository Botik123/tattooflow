import { Navigate, Outlet } from 'react-router-dom';

export const ProtectedRoute = () => {
  // Сессию можно восстановить по refresh-токену, если access истёк
  const token = localStorage.getItem('accessToken') || localStorage.getItem('refreshToken');
  
  if (!token) {
    return <Navigate to="/auth" replace />;
  }

  return <Outlet />;
};