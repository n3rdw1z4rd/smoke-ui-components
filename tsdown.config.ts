import { defineConfig } from 'tsdown';

export default defineConfig({
    // one output file per source module, so dist/ keeps its layout; unlike plain tsc, relative
    // imports get their .js extensions, so Node can load dist/ too. JSX compiles to
    // @n3rdw1z4rd/smoke-ui's runtime (tsconfig's jsxImportSource), which stays a peer dependency.
    entry: ['src/**/*.ts', 'src/**/*.tsx'],
    format: 'esm',
    unbundle: true,
    platform: 'neutral',
    dts: true,
    clean: true,
});
