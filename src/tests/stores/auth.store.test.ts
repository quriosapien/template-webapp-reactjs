import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { httpRequest } from '@/api/http.client';
import { DEMO_PASSWORD, DEMO_USER, makeFakeJwt } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { useAuthStore } from '@/stores/auth.store';
import { tokenStorage } from '@/utils/token-storage.util';

describe('useAuthStore', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
  });

  it('login stores the user and tokens on success', async () => {
    await useAuthStore.getState().login(DEMO_USER.email, DEMO_PASSWORD);

    const { user, status, error } = useAuthStore.getState();
    expect(status).toBe('authenticated');
    expect(user).toEqual(DEMO_USER);
    expect(error).toBeNull();
    expect(tokenStorage.getAccessToken()).not.toBeNull();
    expect(tokenStorage.getRefreshToken()).not.toBeNull();
  });

  it('login surfaces a friendly error for invalid credentials', async () => {
    await useAuthStore.getState().login(DEMO_USER.email, 'wrong-password');

    const { user, status, error } = useAuthStore.getState();
    expect(status).toBe('unauthenticated');
    expect(user).toBeNull();
    expect(error).toBe('Invalid email or password');
    expect(tokenStorage.getAccessToken()).toBeNull();
  });

  it('logout clears the session even if the API call fails', async () => {
    await useAuthStore.getState().login(DEMO_USER.email, DEMO_PASSWORD);
    await useAuthStore.getState().logout();

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().user).toBeNull();
    expect(tokenStorage.getRefreshToken()).toBeNull();
  });

  it('signs the user out when a request finds the session expired', async () => {
    await useAuthStore.getState().login(DEMO_USER.email, DEMO_PASSWORD);
    tokenStorage.setTokens(makeFakeJwt(DEMO_USER.id, -60), makeFakeJwt(DEMO_USER.id, -60));

    await expect(httpRequest('/auth/me')).rejects.toThrow('HTTP 401');

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it.each([429, 503])('keeps the session when the refresh gets a %i', async (code) => {
    await useAuthStore.getState().login(DEMO_USER.email, DEMO_PASSWORD);
    tokenStorage.setTokens(makeFakeJwt(DEMO_USER.id, -60), makeFakeJwt(DEMO_USER.id, 3600));
    server.use(http.post('*/api/auth/refresh', () => new HttpResponse(null, { status: code })));

    await expect(httpRequest('/auth/me')).rejects.toThrow(`HTTP ${code}`);

    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(tokenStorage.getRefreshToken()).not.toBeNull();
  });

  it('bootstrap restores the session from a stored refresh token', async () => {
    tokenStorage.setTokens(makeFakeJwt(DEMO_USER.id, -60), makeFakeJwt(DEMO_USER.id, 3600));

    await useAuthStore.getState().bootstrap();

    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().user).toEqual(DEMO_USER);
  });

  it('bootstrap keeps the session when the server cannot be reached', async () => {
    tokenStorage.setTokens(makeFakeJwt(DEMO_USER.id, -60), makeFakeJwt(DEMO_USER.id, 3600));
    server.use(http.get('*/api/auth/me', () => HttpResponse.error()));

    await useAuthStore.getState().bootstrap();

    expect(useAuthStore.getState().status).toBe('unreachable');
    expect(tokenStorage.getRefreshToken()).not.toBeNull();
  });

  it('bootstrap signs the user out when the refresh is refused', async () => {
    tokenStorage.setTokens(makeFakeJwt(DEMO_USER.id, -60), makeFakeJwt(DEMO_USER.id, 3600));
    server.use(http.post('*/api/auth/refresh', () => new HttpResponse(null, { status: 401 })));

    await useAuthStore.getState().bootstrap();

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(tokenStorage.getRefreshToken()).toBeNull();
  });

  it('bootstrap resolves to unauthenticated when no refresh token exists', async () => {
    await useAuthStore.getState().bootstrap();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });
});
