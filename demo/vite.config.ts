import { defineConfig } from 'vite';
import { smoke } from '@n3rdw1z4rd/smoke-ui/vite-plugin';

// the demo page: npm run demo
export default defineConfig({
    root: import.meta.dirname,
    plugins: [smoke()],
});
