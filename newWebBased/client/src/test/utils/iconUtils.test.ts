import { afterEach, describe, expect, it, vi } from 'vitest';
import { getIconUrl } from '../../utils/iconUtils';

afterEach(() => vi.unstubAllEnvs());

describe('getIconUrl', () => {
  it('uses the current origin for production icons', () => {
    vi.stubEnv('PROD', true);
    expect(getIconUrl(':/icons/boden.png')).toBe('/public/icons/boden.png');
    expect(getIconUrl(':/other.png')).toBe('/public/other.png');
    expect(getIconUrl('boden.png')).toBe('/public/icons/boden.png');
  });

  it('preserves the development server and explicit URLs', () => {
    vi.stubEnv('PROD', false);
    expect(getIconUrl('boden.png')).toBe('http://localhost:3001/public/icons/boden.png');
    expect(getIconUrl('https://example.com/icon.png')).toBe('https://example.com/icon.png');
    expect(getIconUrl()).toBeNull();
  });
});
