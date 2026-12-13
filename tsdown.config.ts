import { defineConfig } from 'tsdown';

export default defineConfig({
    // (only a re-export of @n3rdw1z4rd/core/smoke-ui/components now; core stays a peer dependency)
    entry: ['src/index.ts'],
    format: 'esm',
    unbundle: true,
    platform: 'neutral',
    dts: true,
    clean: true,
});
