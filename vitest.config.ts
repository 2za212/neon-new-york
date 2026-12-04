import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'shanghai-pearl',
    environment: 'node',
    // Scope discovery to the game's own tests; installed skills under skills/ and
    // .forgeax/ carry their own test files that are not part of this project.
    include: ['shanghai/**/__tests__/**/*.test.{ts,js}'],
  },
});
