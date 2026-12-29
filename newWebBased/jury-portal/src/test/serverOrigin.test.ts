import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiBaseUrl, getServerOrigin } from '../utils/serverOrigin';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('jury server origin', () => {
  it('uses the jury origin for API and sockets when the Render proxy is enabled', () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_JURY_PROXY', 'true');
    expect(getServerOrigin()).toBe(window.location.origin);
    expect(getApiBaseUrl()).toBe(`${window.location.origin}/api`);
  });

  it('keeps the existing local development proxy', () => {
    vi.stubEnv('PROD', false);
    vi.stubEnv('VITE_JURY_PROXY', '');
    expect(getServerOrigin()).toBe('http://localhost:3001');
    expect(getApiBaseUrl()).toBe('/api');
  });

  it('keeps the local production server port mapping', () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_JURY_PROXY', '');
    vi.stubGlobal('window', { location: { origin: 'http://192.168.1.4:3002' } });
    expect(getServerOrigin()).toBe('http://192.168.1.4:3001');
    expect(getApiBaseUrl()).toBe('http://192.168.1.4:3001/api');
  });
});
