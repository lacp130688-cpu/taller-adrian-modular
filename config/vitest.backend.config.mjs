import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

// API/backend suites live under tests/Unit and tests/Feature.
// Command: ./node_modules/.bin/vitest run --config config/vitest.backend.config.mjs
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["tests/Unit/**/*.test.ts", "tests/Feature/**/*.test.ts"],
    exclude: ["node_modules", ".next", ".open-next", "database"],
    testTimeout: 15000,
    pool: "forks",
  },
});
