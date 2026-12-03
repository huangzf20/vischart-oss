import react from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, loadEnv } from 'vite';
import { workflow } from 'workflow/vite';
import { AI_FUNCTION_MAX_DURATION_SEC } from './src/lib/generation/functionBudget';
import { buildSecurityHeaders } from './src/lib/securityHeaders';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const supabaseUrl =
    env.VITE_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL ?? '';

  return {
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    plugins: mode === 'test' ? [react()] : [react(), nitro(), workflow()],
    ...(mode === 'test'
      ? {}
      : {
          nitro: {
            serverDir: './server',
            // Only on build: the dev server injects the React Refresh preamble
            // as an inline script, which `script-src 'self'` would block.
            ...(command === 'build'
              ? { routeRules: { '/**': { headers: buildSecurityHeaders(supabaseUrl) } } }
              : {}),
            vercel: {
              // Model calls are aborted before this budget expires (see
              // functionBudget.ts) so the credit refund always gets to run.
              // Everything else keeps the platform default.
              functionRules: {
                '/api/assets/generate': { maxDuration: AI_FUNCTION_MAX_DURATION_SEC },
                '/api/assets/generate-svg': { maxDuration: AI_FUNCTION_MAX_DURATION_SEC },
                '/api/generate': { maxDuration: AI_FUNCTION_MAX_DURATION_SEC },
                '/api/assets/optimize-prompt': { maxDuration: 120 },
                '/api/chart/assistant': { maxDuration: 120 },
                '/api/text/rewrite': { maxDuration: 120 },
              },
            },
          },
        }),
    server: {
      watch: {
        ignored: ['**/.codegraph/**', '**/.output/**', '**/.vercel/**'],
      },
    },
  };
});
