import { fileURLToPath } from 'node:url';
import clientConfig from './vite.config';

export default {
  ...clientConfig,
  cacheDir: fileURLToPath(new URL('./node_modules/.cache/turnfix-isolated-vite', import.meta.url)),
  server: { ...clientConfig.server, proxy: {} },
};
