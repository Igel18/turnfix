import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJuryPortalUrl } from '@/utils/juryPortalUrl';

afterEach(() => vi.unstubAllEnvs());

describe('jury portal URL', () => {
  it('uses the configured Render URL', () => {
    vi.stubEnv('VITE_JURY_PORTAL_URL', 'https://jury.example.com/');
    expect(getJuryPortalUrl()).toBe('https://jury.example.com/jury');
  });

  it('retains the local port 3002 URL', () => {
    vi.stubEnv('VITE_JURY_PORTAL_URL', '');
    expect(getJuryPortalUrl()).toBe(`${window.location.protocol}//${window.location.hostname}:3002/jury`);
  });
});
