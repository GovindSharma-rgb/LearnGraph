import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { LoadingState } from '../../../components/LoadingState';
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'authenticating') return <LoadingState message="Checking teacher access…" />;
  if (status !== 'authenticated') return <Navigate to="/teacher/login" state={{ from: location.pathname + location.search }} replace />;
  return <Outlet />;
}
export function safeTeacherDestination(value) {
  if (typeof value !== 'string' || !value.startsWith('/teacher/') || value.startsWith('//') || value.includes('\\')) return '/teacher/dashboard';
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/teacher/') || url.pathname === '/teacher/login') return '/teacher/dashboard';
    return url.pathname + url.search;
  } catch { return '/teacher/dashboard'; }
}
