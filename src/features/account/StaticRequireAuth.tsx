import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useStaticAuth } from '../../store/useStaticAuth';

export function StaticRequireAuth() {
  const user = useStaticAuth(state => state.user);
  const ready = useStaticAuth(state => state.ready);
  const location = useLocation();
  if (!ready) return <div className="container inner-page" role="status">Checking your session…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }}/>
  return <Outlet/>;
}
