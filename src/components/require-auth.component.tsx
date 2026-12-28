import { Navigate, Outlet, useLocation } from 'react-router';
import { ROUTES } from '@/routes';
import { useAuthStore } from '@/stores/auth.store';

/** Route-group guard: wrap protected <Route>s so children render via <Outlet />. */
export function RequireAuth() {
  const status = useAuthStore((state) => state.status);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const location = useLocation();

  if (status === 'idle' || status === 'loading') {
    return <p className="p-8 text-slate-500">Loading session…</p>;
  }

  if (status === 'unreachable') {
    return (
      <main className="mx-auto mt-16 max-w-xl p-8">
        <p className="mb-6 text-slate-600">Can't reach the server. Try again in a moment.</p>
        <button
          type="button"
          onClick={bootstrap}
          className="rounded-md bg-slate-800 px-4 py-2 font-semibold text-white"
        >
          Retry
        </button>
      </main>
    );
  }

  if (status !== 'authenticated') {
    return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
