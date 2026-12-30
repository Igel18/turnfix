import { fileURLToPath } from 'node:url';
import juryConfig from '../jury-portal/vite.config';

export default {
  ...juryConfig,
  cacheDir: fileURLToPath(new URL('./node_modules/.cache/jury-isolated-vite', import.meta.url)),
  server: { ...juryConfig.server, proxy: {} },
};
