import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/udf-html.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  target: 'es2020',
  external: ['react', 'react-dom'],
  loader: { '.css': 'copy' },
  onSuccess: 'node scripts/copy-css.mjs',
});
