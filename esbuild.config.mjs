import { build } from 'esbuild';

// dist/create-user.mjs is the account CLI (scripts/create-user.ts), for
// `docker compose exec worker node dist/create-user.mjs <email>`.
await build({
  entryPoints: {
    worker: 'src/worker/index.ts',
    'create-user': 'scripts/create-user.ts'
  },
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  packages: 'external',
  outdir: 'dist',
  outExtension: { '.js': '.mjs' }
});
