import { fileURLToPath } from 'node:url';
import juryConfig from '../jury-portal/vite.config';

export default {
  ...juryConfig,
  cacheDir: process.env.TURNFIX_JURY_E2E_CACHE || fileURLToPath(new URL('./node_modules/.cache/jury-isolated-vite', import.meta.url)),
  server: { ...juryConfig.server, proxy: {} },
};
