import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { httpRequest } from '@/api/http.client';
import { RequireAuth } from '@/components/require-auth.component';
import { DEMO_USER, makeFakeJwt } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { useAuthStore } from '@/stores/auth.store';
import { tokenStorage } from '@/utils/token-storage.util';

function renderDashboardRoute() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<p>Secret dashboard</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAuth', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
  });

  it('redirects unauthenticated users to /login', () => {
    useAuthStore.setState({ status: 'unauthenticated' });
    renderDashboardRoute();
    expect(screen.getByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
  });

  it('shows a loading state while the session bootstraps', () => {
    useAuthStore.setState({ status: 'loading' });
    renderDashboardRoute();
    expect(screen.getByText(/loading session/i)).toBeInTheDocument();
  });

  it('renders the protected route when authenticated', () => {
    useAuthStore.setState({ status: 'authenticated', user: DEMO_USER });
    renderDashboardRoute();
    expect(screen.getByText('Secret dashboard')).toBeInTheDocument();
  });

  it('redirects to /login when the session expires while the page is open', async () => {
    useAuthStore.setState({ status: 'authenticated', user: DEMO_USER });
    tokenStorage.setTokens(makeFakeJwt(DEMO_USER.id, -60), makeFakeJwt(DEMO_USER.id, -60));
    renderDashboardRoute();

    await act(() => httpRequest('/auth/me').catch(() => {}));

    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('offers a retry that opens the page once the server is back', async () => {
    tokenStorage.setTokens(makeFakeJwt(DEMO_USER.id, -60), makeFakeJwt(DEMO_USER.id, 3600));
    server.use(http.get('*/api/auth/me', () => HttpResponse.error()));
    await useAuthStore.getState().bootstrap();
    renderDashboardRoute();
    expect(screen.getByText(/can't reach the server/i)).toBeInTheDocument();

    server.resetHandlers();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Secret dashboard')).toBeInTheDocument();
  });
});
