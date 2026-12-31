import { fileURLToPath } from 'node:url';
import clientConfig from './vite.config';

export default {
  ...clientConfig,
  cacheDir: process.env.TURNFIX_CLIENT_E2E_CACHE || fileURLToPath(new URL('./node_modules/.cache/turnfix-isolated-vite', import.meta.url)),
  server: { ...clientConfig.server, proxy: {} },
};
