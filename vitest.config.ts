import { defineConfig } from 'vitest/config';
import { materialIcons } from './build/icons-plugin.ts';

export default defineConfig({
  plugins: [materialIcons()],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 120_000,
    // Its 0.4.0 build has one import without a file extension, which Node's loader rejects;
    // running it through Vite (as the app build does) resolves it.
    server: { deps: { inline: ['@material/material-color-utilities'] } },
  },
});
