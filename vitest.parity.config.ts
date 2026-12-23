import { defineConfig } from "vitest/config";

// Needs the network, so it is separate from the unit tests.
export default defineConfig({
  test: { include: ["packages/teif/parity/*.test.ts"], testTimeout: 30_000 },
});
