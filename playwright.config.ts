import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout dans un vrai navigateur (Chromium, WebGL via SwiftShader).
 * Les serveurs de dev sont lancés automatiquement s'ils ne tournent pas déjà.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: 'http://localhost:5183',
    viewport: { width: 1280, height: 720 },
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
  // Serveurs dédiés aux tests (ports distincts du dev) : le serveur travaille sur une
  // COPIE de content/ pour que les tests d'édition ne modifient jamais le dépôt.
  webServer: [
    {
      command:
        'rm -rf test-results/content && mkdir -p test-results && cp -r content test-results/content && CONTENT_DIR=$PWD/test-results/content PORT=3101 DATABASE_URL= pnpm --filter @elementa/server start',
      url: 'http://localhost:3101/api/health',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'CONTENT_DIR=$PWD/test-results/content API_PROXY=http://localhost:3101 VITE_DEFAULT_ART=classic pnpm --filter @elementa/game exec vite --port 5183 --strictPort --bypass-lock',
      url: 'http://localhost:5183',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'VITE_GAME_URL=http://localhost:5183 API_PROXY=http://localhost:3101 pnpm --filter @elementa/studio exec vite --port 5184 --strictPort --bypass-lock',
      url: 'http://localhost:5184',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
