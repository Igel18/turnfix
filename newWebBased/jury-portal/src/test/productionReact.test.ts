// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { build, type Plugin } from 'vite';
import { describe, expect, it } from 'vitest';

describe('jury portal production build', () => {
  it('bundles one React installation for the portal and shared components', async () => {
    const reactRoots = new Set<string>();
    let sharedFormulaIncluded = false;
    const inspectReact: Plugin = {
      name: 'inspect-react-installations',
      generateBundle() {
        for (const id of this.getModuleIds()) {
          const path = id.replace(/\\/g, '/');
          if (path.endsWith('/shared/dist/components/LinkedFormulaInput.js')) sharedFormulaIncluded = true;
          const match = path.match(/^(.*\/node_modules\/react)\/(?:index\.js|cjs\/react\.production(?:\.min)?\.js)$/);
          if (match) reactRoots.add(match[1]);
        }
      },
    };
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    await build({
      root,
      configFile: resolve(root, 'vite.config.ts'),
      plugins: [inspectReact],
      build: { write: false },
      logLevel: 'silent',
    });
    expect(sharedFormulaIncluded).toBe(true);
    expect([...reactRoots]).toHaveLength(1);
  }, 60000);
});
